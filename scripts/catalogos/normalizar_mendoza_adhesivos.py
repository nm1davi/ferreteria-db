"""
Normaliza la lista de MENDOZA ADHESIVOS para el importador de "Pedidos a proveedores".

    pip install openpyxl
    python normalizar_mendoza_adhesivos.py LISTA.xlsx --salida CARPETA

Toma código, descripción y precio de lista sin IVA. La columna Proveedor no se usa.
"""
import argparse
from pathlib import Path

import openpyxl
from openpyxl.styles import Font


def leer(ruta):
    hoja = openpyxl.load_workbook(ruta, data_only=True).worksheets[0]
    filas = hoja.iter_rows(max_col=3, values_only=True)
    for fila in filas:
        if [str(v).strip() for v in fila] == ["CODIGO", "DESCRIPCION", "PRECIO"]:
            break
    else:
        raise SystemExit("No se encontró la fila CODIGO | DESCRIPCION | PRECIO")
    for codigo, descripcion, precio in filas:
        if codigo is not None or descripcion is not None:
            yield " ".join(str(codigo or "").split()), " ".join(str(descripcion or "").split()), precio


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista de MENDOZA ADHESIVOS")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    productos, omitidos = {}, []
    for codigo, descripcion, precio in leer(args.lista):
        if not any(c.isdigit() for c in codigo):
            codigo = codigo.replace(" ", "-")  # con espacios y sin números el importador lo rechaza
        numero = round(precio, 2) if isinstance(precio, (int, float)) else 0
        # El importador no reconoce un producto sin precio cuyo código tampoco tiene números
        if not codigo or not any(c.isalnum() for c in descripcion) or not (numero or any(c.isdigit() for c in codigo)):
            omitidos.append(f"{codigo} {descripcion} {precio}")
        elif codigo in productos:
            raise SystemExit(f"Código repetido: {codigo}")
        else:
            productos[codigo] = (descripcion, numero or None)

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "MENDOZA ADHESIVOS"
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
    libro.save(salida / "MENDOZA_ADHESIVOS_normalizado.xlsx")

    print(f"{len(productos)} productos")
    print("Omitidos:", " | ".join(omitidos) or "ninguno")
    print("Sin precio:", ", ".join(c for c, d in productos.items() if d[1] is None) or "ninguno")


if __name__ == "__main__":
    main()
