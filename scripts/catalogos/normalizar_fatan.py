"""
Normaliza la lista de varillas roscadas de FATAN para el importador de "Pedidos a proveedores".

    pip install openpyxl
    python normalizar_fatan.py LISTA.xlsx --salida CARPETA

Genera FATAN_normalizado.xlsx: Código | Descripción | Precio de lista, con un producto por cada precio de las tablas
UNC, SAE y métrica. El precio es por unidad, sin la bonificación. FATAN no tiene códigos: los internos se arman con las
medidas, DH-FAT-UNC-1/2-13-1045ZIN, así que el mismo producto recibe siempre el mismo. "1.1/8" es 1 1/8.
"""
import argparse
import re
from fractions import Fraction
from pathlib import Path

import openpyxl
from openpyxl.styles import Font

VARIANTES = {  # título de la columna → (código, material si difiere del de la tabla, terminación)
    "NATURALES": ("NAT", "", "natural"),
    "NAT": ("NAT", "", "natural"),
    "ZINCADAS": ("ZIN", "", "zincada"),
    "ZINC": ("ZIN", "", "zincada"),
    "IZQ.": ("IZQ", "", "rosca izquierda"),
    "ACERO 1045 NATURAL": ("1045NAT", "acero 1045", "natural"),
    "ACERO 1045 ZINCADAS": ("1045ZIN", "acero 1045", "zincada"),
}
TABLAS = [  # título de la tabla → (código, tipo, material, si es métrica)
    (r"UNC-SAE 1010 x 1 metro", "UNC", "UNC", "SAE 1010", False),
    (r"S\.A\.E\. HIERRO 1010 x 1 metro", "SAE", "SAE", "hierro 1010", False),
    (r"METRICA-SAE 1010 ?x ?1 metro", "MET", "métrica", "SAE 1010", True),
]


def limpiar(valor):
    return re.sub(r"\s+", " ", str(valor if valor is not None else "")).strip()


def medida(valor):
    """1.75 → "1 3/4"; "1/2(13H)" → "1/2" """
    if isinstance(valor, (int, float)):
        entero, resto = divmod(Fraction(valor).limit_denominator(64), 1)
        return " ".join(str(p) for p in (entero, resto) if p)
    return re.sub(r"\(.*\)", "", limpiar(valor)).strip()


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista de precios de FATAN")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    hoja = openpyxl.load_workbook(args.lista, data_only=True).worksheets[0]
    titulos = [c for fila in hoja.iter_rows() for c in fila if limpiar(c.value).startswith("VARILLAS ROSCA")]
    productos = []
    for titulo in titulos:
        tabla = next((t for t in TABLAS if re.search(t[0], limpiar(titulo.value), re.I)), None)
        if not tabla:
            raise SystemExit(f"Tabla nueva, sin configurar: “{limpiar(titulo.value)}”")
        _, clave, tipo, material, metrica = tabla
        # El encabezado ocupa dos filas; la tabla sigue hasta la columna de cantidad por atado
        fila = next(
            n for n in range(titulo.row, titulo.row + 6)
            if any(limpiar(hoja.cell(n, c).value) in VARIANTES for c in range(titulo.column, titulo.column + 5))
        )
        i_atado = next(c for c in range(titulo.column, 20) if limpiar(hoja.cell(fila, c).value) == "x atado")
        nombres = {c: limpiar(hoja.cell(fila, c).value) for c in range(titulo.column + 2, i_atado)}
        nuevas = [nombre for nombre in nombres.values() if nombre not in VARIANTES]
        if nuevas:
            raise SystemExit(f"Columna nueva, sin configurar: {nuevas}")
        fila += 1
        while isinstance(hoja.cell(fila, titulo.column + 1).value, (int, float)):
            diametro = medida(hoja.cell(fila, titulo.column).value)
            hilos, atado = hoja.cell(fila, titulo.column + 1).value, hoja.cell(fila, i_atado).value
            rosca = f"M{diametro} paso {hilos:.2f}" if metrica else f'{diametro}" {hilos:g}H'
            for c in nombres:
                precio = hoja.cell(fila, c).value
                if not isinstance(precio, (int, float)) or precio <= 0:
                    continue
                sufijo, otro_material, terminacion = VARIANTES[nombres[c]]
                productos.append(
                    (
                        f"DH-FAT-{clave}-{diametro.replace(' ', '.')}-{hilos:g}-{sufijo}",
                        f"Varilla roscada {tipo} {otro_material or material} {rosca} x 1 metro {terminacion}"
                        + (f" ({atado} unid. x atado)" if atado else ""),
                        round(precio, 2),
                    )
                )
            fila += 1
    if len({p[0] for p in productos}) < len(productos):
        raise SystemExit("Hay códigos repetidos")

    libro = openpyxl.Workbook()
    salida_hoja = libro.active
    salida_hoja.title = "FATAN"
    salida_hoja.append(["Código", "Descripción", "Precio de lista"])
    for producto in productos:
        salida_hoja.append(producto)
    for celda in salida_hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in salida_hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (30, 90, 18)):
        salida_hoja.column_dimensions[columna].width = ancho
    salida_hoja.freeze_panes = "A2"
    salida_hoja.auto_filter.ref = salida_hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "FATAN_normalizado.xlsx")
    print(f"{len(titulos)} tablas → {len(productos)} productos")


if __name__ == "__main__":
    main()
