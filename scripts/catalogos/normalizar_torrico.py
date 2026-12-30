"""
Normaliza la lista de CARLOS TORRICO SRL para el importador de "Pedidos a proveedores".

    pip install openpyxl
    python normalizar_torrico.py LISTA.xlsx --salida CARPETA

Usa el precio sugerido de venta a comercio sin IVA. La lista no trae códigos: cada producto lleva uno interno,
DH-TOR-000000, calculado con su descripción. No cambia si solo varían acentos, espacios, signos o mayúsculas.
"""
import argparse
import re
import unicodedata
import zlib
from pathlib import Path

import openpyxl
from openpyxl.styles import Font

PRECIO = "PRECIO SUGERIDO DE VENTA COMERCIO (SIN I.V.A.)"


def codigo_interno(descripcion):
    texto = unicodedata.normalize("NFD", descripcion.upper().replace(",", "."))
    texto = "".join(c for c in texto if not unicodedata.combining(c))
    esencial = " ".join(re.findall(r"\d+(?:\.\d+)?|[A-Z]+", texto))
    return f"DH-TOR-{zlib.crc32(esencial.encode()) % 10**6:06d}"


def leer(ruta):
    hoja = openpyxl.load_workbook(ruta, data_only=True).worksheets[0]
    # El título de cada columna está repartido en varias filas
    inicio = next((n for n, (a, *_) in enumerate(hoja.iter_rows(values_only=True), 1) if a == "DESCRIPCION"), None)
    if not inicio:
        raise SystemExit("No se encontró la columna DESCRIPCION")
    for columna in range(2, hoja.max_column + 1):
        titulo = " ".join(str(hoja.cell(n, columna).value or "").strip() for n in range(inicio - 1, inicio + 3))
        if titulo.upper() == PRECIO:
            break
    else:
        raise SystemExit(f"No se encontró la columna {PRECIO}")
    for fila in range(inicio + 3, hoja.max_row + 1):
        descripcion, precio = hoja.cell(fila, 1).value, hoja.cell(fila, columna).value
        if descripcion and not str(descripcion).startswith("NOTA"):
            yield " ".join(str(descripcion).split()), round(precio, 2) if isinstance(precio, (int, float)) and precio > 0 else None


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista de CARLOS TORRICO SRL")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    productos = {}
    for datos in leer(args.lista):
        codigo = codigo_interno(datos[0])
        if codigo in productos:
            raise SystemExit(f"Código repetido {codigo}: {productos[codigo][0]} / {datos[0]}")
        productos[codigo] = datos

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "TORRICO"
    hoja.append(["Código", "Descripción", "Precio de lista"])
    for codigo, datos in productos.items():
        hoja.append([codigo, *datos])
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (18, 90, 18)):
        hoja.column_dimensions[columna].width = ancho
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "TORRICO_normalizado.xlsx")

    print(f"{len(productos)} productos")
    print("Sin precio:", ", ".join(d for d, p in productos.values() if p is None) or "ninguno")


if __name__ == "__main__":
    main()
