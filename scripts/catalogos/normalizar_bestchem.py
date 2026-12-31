"""
Normaliza la lista en PDF de BESTCHEM para el importador de "Pedidos a proveedores".

    pip install openpyxl pymupdf
    python normalizar_bestchem.py LISTA.pdf --dolar 1655 --salida CARPETA

El precio es "P.U. USD c/bonif." pasado a pesos: ya trae la bonificación de cada producto, así que no hay que volver a
cargarla en la aplicación. "P.U. USD s/IVA" solo se usa para comprobar que los importes de cada fila se leyeron bien.
"""
import argparse
import re
from collections import Counter
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import openpyxl
import pymupdf
from openpyxl.styles import Font

# Dónde empieza y termina cada columna, en puntos
COLUMNAS = {
    "codigo": (75, 135),
    "producto": (135, 300),
    "medida": (300, 368),
    "envase": (368, 424),
    "cantidad": (424, 450),
    "precio": (450, 492),
    "bonificacion": (492, 526),
    "bonificado": (526, 570),
}
IMPORTE = re.compile(r"\d+,\d\d")


def tipo_de_sellador(seccion, uso):
    """Lo que falta en la descripción para que aparezca al buscar “sellador”"""
    if "SILICONA" in seccion:
        return "Sellador de silicona "
    if seccion == "SELLADORES DE POLIURETANO" or uso.startswith("Caucho"):
        return "Sellador "
    return ""


def numero(texto):
    return Decimal(texto.replace(",", ".").replace("%", ""))


def leer_pagina(pagina):
    celdas, secciones = [], []
    for bloque in pagina.get_text("dict")["blocks"]:
        for linea in bloque.get("lines", []):
            for tramo in linea["spans"]:
                x0, y0, x1, y1 = tramo["bbox"]
                if x0 < 40 and tramo["size"] > 8.5 and "Bold" in tramo["font"]:
                    secciones.append((y0, " ".join(tramo["text"].split())))
                columna = next((c for c, (a, b) in COLUMNAS.items() if a <= (x0 + x1) / 2 < b), None)
                if columna and tramo["text"].strip():
                    celdas.append(((y0 + y1) / 2, columna, " ".join(tramo["text"].split()), "Bold" in tramo["font"]))
    filas = [{"y": y, **{c: [] for c in COLUMNAS}} for y, columna, texto, _ in celdas if columna == "precio" and IMPORTE.fullmatch(texto)]
    # Los encabezados van en negrita más chica y lejos de las filas; cada texto va con la fila más cercana en altura
    for y, columna, texto, negrita in sorted(celdas):
        fila = min(filas, key=lambda f: abs(f["y"] - y), default=None)
        if fila and abs(fila["y"] - y) < 14 and (columna != "codigo" or negrita):
            fila[columna].append(texto)
    for fila in filas:
        fila["seccion"] = max(s for s in secciones if s[0] < fila["y"])[1]
    return filas


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista en PDF de BESTCHEM")
    opciones.add_argument("lista")
    opciones.add_argument("--dolar", type=Decimal, required=True, help="pesos por dólar")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    productos, bonificaciones = {}, Counter()
    for pagina in pymupdf.open(args.lista):
        for fila in leer_pagina(pagina):
            unicas = [fila[c] for c in ("codigo", "medida", "cantidad", "precio", "bonificacion", "bonificado")]
            if any(len(c) != 1 for c in unicas) or not fila["producto"] or not fila["envase"]:
                raise SystemExit(f"Fila incompleta en la página {pagina.number + 1}: {fila}")
            codigo, medida, cantidad, precio, bonificacion, bonificado = (c[0] for c in unicas)
            if abs(numero(precio) * (1 - numero(bonificacion) / 100) - numero(bonificado)) > Decimal("0.02"):
                raise SystemExit(f"Los importes no concuerdan: {codigo} {precio} {bonificacion} {bonificado}")
            if codigo in productos:
                raise SystemExit(f"Código repetido: {codigo}")
            nombre, uso, envase = fila["producto"][0], " ".join(fila["producto"][1:]), " ".join(fila["envase"])
            descripcion = tipo_de_sellador(fila["seccion"], uso) + " - ".join(t for t in (nombre, uso, medida if medida != "–" else "", envase) if t)
            if cantidad != "1":
                descripcion += f" (x {cantidad} {'docenas' if envase == 'Docena' else 'unid.'})"
            productos[codigo] = (descripcion, float((numero(bonificado) * args.dolar).quantize(Decimal("0.01"), ROUND_HALF_UP)))
            bonificaciones[bonificacion] += 1

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "BESTCHEM"
    hoja.append(["Código", "Descripción", "Precio de lista"])
    for codigo, datos in productos.items():
        hoja.append([codigo, *datos])
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (14, 110, 18)):
        hoja.column_dimensions[columna].width = ancho
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "BESTCHEM_normalizado.xlsx")

    print(f"{len(productos)} productos")
    print("Bonificaciones de la lista:", dict(bonificaciones.most_common()))


if __name__ == "__main__":
    main()
