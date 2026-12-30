"""
Normaliza la lista de precios de DE PASCALE para el importador de "Pedidos a proveedores".

    pip install openpyxl
    python normalizar_de_pascale.py LISTA.xlsx --dolar 1234.50 --salida CARPETA

Genera DE_PASCALE_normalizado.xlsx: Código | Descripción (Compra mín.: X unid.) | Precio de lista. El precio de lista,
en dólares, se pasa a pesos con la cotización indicada; sin IVA, descuentos, bonificaciones ni recargos.
Las inconsistencias se muestran al terminar.
"""
import argparse
import re
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import openpyxl
from openpyxl.styles import Font

TITULOS = ("CÓDIGO", "DESCRIPCIÓN", "PRECIO LISTA (USD)", "CANT. MÍNIMA")


def limpiar(valor):
    return re.sub(r"\s+", " ", str(valor if valor is not None else "")).strip()


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista de precios de DE PASCALE")
    opciones.add_argument("lista")
    opciones.add_argument("--dolar", type=Decimal, required=True, help="pesos por dólar")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    filas = openpyxl.load_workbook(args.lista, data_only=True).worksheets[0].iter_rows(values_only=True)
    encabezado = [limpiar(t).upper() for t in next(filas)]
    faltan = [t for t in TITULOS if t not in encabezado]
    if faltan:
        raise SystemExit(f"Faltan columnas: {', '.join(faltan)}")
    columnas = [encabezado.index(t) for t in TITULOS]

    productos, avisos = {}, []
    for n, fila in enumerate(filas, 2):
        codigo, descripcion, precio, minima = (fila[i] for i in columnas)
        codigo, descripcion, minima = limpiar(codigo), limpiar(descripcion), limpiar(minima)
        if not codigo and not descripcion:
            continue
        if not codigo or not descripcion:
            avisos.append(f"Fila {n}: falta el código o la descripción, no se importa. {codigo}{descripcion}")
            continue
        pesos = None
        if isinstance(precio, (int, float)) and precio > 0:
            pesos = float((Decimal(repr(precio)) * args.dolar).quantize(Decimal("0.01"), ROUND_HALF_UP))
        else:
            avisos.append(f"Fila {n}, {codigo}: sin precio. {descripcion}")
        if re.fullmatch(r"[1-9]\d*", minima):
            descripcion += f" (Compra mín.: {minima} unid.)"
        else:
            avisos.append(f"Fila {n}, {codigo}: sin cantidad mínima. {descripcion}")
        producto = (codigo, descripcion, pesos)
        if codigo not in productos:
            productos[codigo] = producto
        elif productos[codigo] == producto:
            avisos.append(f"Fila {n}, {codigo}: repetido con los mismos datos, queda una vez")
        else:
            avisos.append(f"Fila {n}, {codigo}: REPETIDO CON OTROS DATOS. {productos[codigo]} / {producto}")

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "DE PASCALE"
    hoja.append(["Código", "Descripción", "Precio de lista"])
    for producto in productos.values():
        hoja.append(producto)
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (18, 110, 18)):
        hoja.column_dimensions[columna].width = ancho
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "DE_PASCALE_normalizado.xlsx")

    print(f"{len(productos)} productos")
    print("\n".join(avisos))


if __name__ == "__main__":
    main()
