"""
Normaliza la lista de precios de TADE (FGP) para el importador de "Pedidos a proveedores".

    pip install openpyxl xlrd
    python normalizar_tade.py LISTA.xls --salida CARPETA

Genera TADE_normalizado.xlsx: Código | Detalle + descripción | Precio de lista FGP, sin IVA ni descuentos. Une la lista
general y la de bulones; la hoja de cambios de precios solo repite productos y se usa para comprobar. En bulones el
precio es por caja, salvo en las mariposas. Las inconsistencias se muestran al terminar.
"""
import argparse
import re
from pathlib import Path

import openpyxl
import xlrd
from openpyxl.styles import Font


def limpiar(valor):
    if isinstance(valor, float) and valor.is_integer():
        valor = int(valor)
    return re.sub(r"\s+", " ", str(valor)).strip()


def leer(hoja):
    for fila in map(hoja.row_values, range(hoja.nrows)):
        codigo, detalle, descripcion, precio = limpiar(fila[0]), limpiar(fila[1]), limpiar(fila[2]), fila[3]
        if re.fullmatch(r"[\w./-]*\d[\w./-]*", codigo) and detalle:  # sin código es un título de categoría
            yield codigo, f"{detalle} {descripcion}".strip(), round(precio, 2) if isinstance(precio, float) and precio > 0 else None


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista de precios de TADE")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    hojas = xlrd.open_workbook(args.lista).sheets()
    productos, avisos = {}, []
    for hoja in sorted(hojas, key=lambda h: "CAMBIOS" in h.name.upper()):  # los cambios, al final
        for producto in leer(hoja):
            previo = productos.setdefault(producto[0], producto)
            if previo is producto and "CAMBIOS" in hoja.name.upper():
                avisos.append(f"Solo figura en la hoja de cambios: {producto}")
            elif previo != producto:
                avisos.append(f"Código repetido con otros datos, queda el primero: {previo} / {producto}")
            elif previo is producto and (producto[2] or 0) < 1:
                avisos.append(f"{'Precio simbólico' if producto[2] else 'Sin precio'}: {producto}")
            elif previo is not producto and "CAMBIOS" not in hoja.name.upper():
                avisos.append(f"Código repetido con los mismos datos: {producto[0]}")

    libro = openpyxl.Workbook()
    salida_hoja = libro.active
    salida_hoja.title = "TADE"
    salida_hoja.append(["Código", "Descripción", "Precio de lista"])
    for producto in productos.values():
        salida_hoja.append(producto)
    for celda in salida_hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in salida_hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (14, 90, 18)):
        salida_hoja.column_dimensions[columna].width = ancho
    salida_hoja.freeze_panes = "A2"
    salida_hoja.auto_filter.ref = salida_hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "TADE_normalizado.xlsx")
    print(f"{len(productos)} productos")
    print("\n".join(avisos))


if __name__ == "__main__":
    main()
