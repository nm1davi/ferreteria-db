"""
Normaliza la lista de INDUSTRIA SKOTNICA para el importador de "Pedidos a proveedores".

    pip install openpyxl
    python normalizar_skotnica.py LISTA.xls --dolar 1655 --salida CARPETA

El .xls que baja de la web del proveedor es en realidad una página HTML, con precios en dólares como "=337/10000".
Usa el Precio Lista, sin bonificación, descuento por pago en efectivo ni IVA, y lo pasa a pesos.
El precio es por unidad: la compra mínima solo se agrega a la descripción.
"""
import argparse
import html
import re
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import openpyxl
from openpyxl.styles import Font

TITULOS = ["Cod", "Producto", "Cant.Minima", "Precio Lista", "Precio Bonif", "Precio Efec"]


def leer(ruta):
    """Filas de seis celdas; los encabezados de Familia y Grupo ocupan una sola"""
    texto = Path(ruta).read_text(encoding="utf-8")
    for fila in re.split(r"<TR[^>]*>", texto, flags=re.IGNORECASE):
        celdas = re.findall(r"<TD[^>]*>(.*?)</TD>", fila, flags=re.IGNORECASE | re.DOTALL)
        celdas = [html.unescape(re.sub(r"<[^>]+>", "", c)).strip() for c in celdas]
        if len(celdas) == len(TITULOS) and celdas != TITULOS:
            yield celdas


def a_pesos(precio, dolar):
    partes = re.fullmatch(r"=(\d+)/(\d+)", precio)
    if not partes:
        raise SystemExit(f"Precio con otro formato: {precio}")
    pesos = Decimal(partes[1]) / Decimal(partes[2]) * dolar
    return pesos.quantize(Decimal("0.01"), ROUND_HALF_UP) or None


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista de INDUSTRIA SKOTNICA")
    opciones.add_argument("lista")
    opciones.add_argument("--dolar", type=Decimal, required=True, help="pesos por dólar")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    productos, repetidos, distintos = {}, [], []
    for codigo, producto, minimo, precio, *_ in leer(args.lista):
        # El grupo C09NAC repite las descripciones del C09A con otro precio
        origen = " NACIONAL" if codigo.startswith("C09NAC") else ""
        descripcion = f"{' '.join(producto.split())}{origen} (Compra mín.: {minimo} unid.)"
        datos = (descripcion, a_pesos(precio, args.dolar))
        if codigo not in productos:
            productos[codigo] = datos
        else:
            (repetidos if productos[codigo] == datos else distintos).append(codigo)
    if not productos:
        raise SystemExit("No se encontraron productos: ¿cambió el formato de la lista?")

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "SKOTNICA"
    hoja.append(["Código", "Descripción", "Precio de lista"])
    for codigo, datos in productos.items():
        hoja.append([codigo, *datos])
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (20, 75, 18)):
        hoja.column_dimensions[columna].width = ancho
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "SKOTNICA_normalizado.xlsx")

    print(f"{len(productos)} productos")
    print(f"Filas repetidas iguales, omitidas: {len(repetidos)}, de {len(set(repetidos))} códigos: {', '.join(sorted(set(repetidos)))}")
    print("Códigos con datos distintos, queda el primero:", ", ".join(distintos) or "ninguno")
    print("Sin precio:", ", ".join(c for c, d in productos.items() if d[1] is None) or "ninguno")


if __name__ == "__main__":
    main()
