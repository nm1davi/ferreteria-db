"""
Normaliza la lista de MORANO para el importador de "Pedidos a proveedores".

    pip install openpyxl xlrd
    python normalizar_morano.py LISTA.xls --salida CARPETA

El precio es el de la columna "DTO OFF 10% MENSUAL", que ya está en pesos y con ese descuento hecho.
Las hojas visibles que no tienen esa columna no se incluyen y se avisa cuáles son.
"""
import argparse
from pathlib import Path

import openpyxl
import xlrd
from openpyxl.styles import Font

PRECIO = "DTO OFF 10% MENSUAL"


def limpiar(valor):
    return " ".join(str(valor).split())


def leer(hoja):
    """Productos [código, descripción, precio] de una hoja, o None si no trae la columna del precio"""
    for n in range(hoja.nrows):
        titulos = [limpiar(v).upper() for v in hoja.row_values(n)]
        if "CODIGO" in titulos and "DESCRIPCION" in titulos:
            break
    else:
        return []
    if PRECIO not in titulos:
        return None
    columnas = [titulos.index(t) for t in ("CODIGO", "DESCRIPCION", PRECIO)]
    filas = ([hoja.cell_value(r, c) for c in columnas] for r in range(n + 1, hoja.nrows))
    return [(limpiar(c), limpiar(d), p) for c, d, p in filas if limpiar(c)]


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista de MORANO")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    productos = {}
    for hoja in xlrd.open_workbook(args.lista).sheets():
        if hoja.visibility:
            continue
        filas = leer(hoja)
        if filas is None:
            print(f"Sin la columna {PRECIO}, no incluida: {hoja.name}")
        for codigo, descripcion, precio in filas or []:
            datos = (descripcion, round(precio, 2) if isinstance(precio, float) and precio > 0 else None)
            if productos.setdefault(codigo, datos) != datos:
                raise SystemExit(f"Código repetido con otros datos: {codigo}")
    if not productos:
        raise SystemExit("No se encontraron productos: ¿cambió el formato de la lista?")

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "MORANO"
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
    libro.save(salida / "MORANO_normalizado.xlsx")

    print(f"{len(productos)} productos")
    print("Sin precio:", ", ".join(c for c, d in productos.items() if d[1] is None) or "ninguno")


if __name__ == "__main__":
    main()
