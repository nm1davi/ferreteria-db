"""
Normaliza la lista de precios de CADENAS GIORDANINO para el importador de "Pedidos a proveedores".

    pip install openpyxl
    python normalizar_giordanino.py LISTA.xlsx --salida CARPETA

Genera GIORDANINO_normalizado.xlsx: Código | Artículo (datos y unidad) | Precio de lista. El precio es el BASE, sin
bonificación. La unidad de venta va entre paréntesis cuando no es por unidad ("x KG", "x DOCENA"), salvo en las cadenas
que indican su peso por metro: "(KG-MT 0.120)" ya las identifica y se venden por kilo.
Las inconsistencias se muestran al terminar.
"""
import argparse
import re
from datetime import datetime
from pathlib import Path

import openpyxl
from openpyxl.styles import Font

UNIDADES = {
    "UN": "", "KG": "x KG", "PAR": "x PAR", "DOC": "x DOCENA", "JGO": "x JUEGO", "MT": "x METRO", "ROL": "x ROLLO",
    "C6": "x 6 UN.", "C12": "x 12 UN.", "C30": "x 30 UN.", "UNC": "x 100 UN.",
    "MTC": "x 100 MTS", "M50": "x 50 MTS", "M25": "x 25 MTS",
}  # fmt: skip
# Título de la sección → lo que falta en el artículo para identificarlo
CONTEXTO = [
    (r"AUTOS Y CAMIONETAS", "CADENA PANTANERA AUTO/CAMIONETA {}"),
    (r"PANTANERAS PARA CAMIONES|PUAS PARA CAMIONES", "CADENA PANTANERA CAMION {}"),
    (r"^FRENTERAS$", "FRENTERA DE BRONCE {}"),
    (r"^MAQUINA DE TIRAR ALAMBRE$", "{} P/MAQUINA DE TIRAR ALAMBRE"),
]


def limpiar(valor):
    return re.sub(r"\s+", " ", str(valor if valor is not None else "")).strip()


def describir(seccion, articulo, datos, unidad):
    for patron, plantilla in CONTEXTO:
        if re.search(patron, seccion) and "MAQUINA" not in articulo:
            articulo = plantilla.format(articulo)
    if unidad not in UNIDADES:
        raise SystemExit(f"Unidad nueva, sin configurar: “{unidad}” en {articulo}")
    venta = UNIDADES[unidad]
    if datos == "KG-MT":  # la lista no completó el peso
        datos = ""
    if datos.isdigit() and unidad == "KG":  # arandelas: unidades por kilo
        return f"{articulo} (aprox. {datos} UN. x KG)"
    dicho = datos.startswith("KG-MT ") or (unidad == "ROL" and "ROLLO" in articulo) or venta.upper()[2:] in datos.upper()
    if unidad in ("MTC", "M50", "M25", "UNC") and dicho:
        partes = [datos if "X" in datos.upper() else f"x {datos}"]
    else:
        partes = [datos, "" if dicho and unidad != "KG" or datos.startswith("KG-MT ") else venta]
    partes = [p for p in partes if p]
    return f"{articulo} ({' - '.join(partes)})" if partes else articulo


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista de precios de CADENAS GIORDANINO")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    filas = openpyxl.load_workbook(args.lista, data_only=True).worksheets[0].iter_rows(max_col=7, values_only=True)
    fecha = None
    for fila in filas:
        fecha = next((v for v in fila if isinstance(v, datetime)), fecha)
        if [limpiar(v) for v in fila[:5]] == ["COD.", "ARTICULO", "DATOS", "UN.", "BASE"]:
            break
    else:
        raise SystemExit("No se encontró la fila de títulos")

    productos, avisos, seccion = {}, [], ""
    for fila in filas:
        codigo, articulo, datos, unidad = (limpiar(v) for v in fila[:4])
        precio = fila[4]
        if not articulo:
            seccion = codigo or seccion
            continue
        if not codigo:
            avisos.append(f"Sin código, no se importa: {articulo} {precio}")
            continue
        numero = isinstance(precio, (int, float)) and precio > 0
        producto = (codigo, describir(seccion, articulo, datos, unidad), round(precio, 2) if numero else None)
        if codigo in productos:
            iguales = productos[codigo] == producto
            avisos.append(f"Código repetido, {'mismos datos' if iguales else 'OTROS DATOS, queda el primero'}: {productos[codigo]} / {producto}")
            continue
        productos[codigo] = producto
        if not numero:
            avisos.append(f"Sin precio: {codigo} {producto[1]}")

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "GIORDANINO"
    hoja.append(["Código", "Descripción", "Precio de lista"])
    for producto in productos.values():
        hoja.append(producto)
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (14, 85, 18)):
        hoja.column_dimensions[columna].width = ancho
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "GIORDANINO_normalizado.xlsx")
    print(f"{len(productos)} productos" + (f", lista del {fecha:%d/%m/%Y}" if fecha else ""))
    print("\n".join(avisos))


if __name__ == "__main__":
    main()
