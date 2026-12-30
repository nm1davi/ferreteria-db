"""
Normaliza la lista en PDF de ANSA para el importador de "Pedidos a proveedores".

    pip install openpyxl pymupdf
    python normalizar_ansa.py LISTA.pdf --salida CARPETA

Toma "$ Unit. S/IVA" tal como figura y suma el empaque a la descripción. Los productos sin código llevan uno interno,
DH-ANSA-000000, calculado con la descripción: el mismo producto recibe siempre el mismo.
"""
import argparse
import re
import zlib
from pathlib import Path

import openpyxl
import pymupdf
from openpyxl.styles import Font

# código (puede faltar), descripción, $, precio (o guion si no tiene) y empaque (puede faltar)
RENGLON = re.compile(r"(?:(\d+[A-Z]?) )?([A-ZÁÉÍÓÚÑ].*?) \$ ([\d.]+,\d\d|-)(?: (.+))?")


def renglones(pagina):
    """Junta de izquierda a derecha las palabras que están a la misma altura"""
    filas = []
    for x0, y0, _, y1, palabra, *_ in sorted(pagina.get_text("words"), key=lambda w: (w[1] + w[3], w[0])):
        altura = (y0 + y1) / 2
        if not filas or altura - filas[-1][0] > 3:
            filas.append((altura, []))
        filas[-1][1].append((x0, palabra))
    return [" ".join(p for _, p in sorted(palabras)) for _, palabras in filas]


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista en PDF de ANSA")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    productos, avisos, sobrantes = {}, [], []
    for pagina in pymupdf.open(args.lista):
        for renglon in renglones(pagina):
            partes = RENGLON.fullmatch(renglon)
            if not partes:
                sobrantes.append(renglon)
                continue
            codigo, articulo, precio, empaque = partes.groups()
            datos = (
                f"{articulo} ({empaque})" if empaque else articulo,
                None if precio == "-" else float(precio.replace(".", "").replace(",", ".")),
            )
            if not codigo:
                codigo = f"DH-ANSA-{zlib.crc32(articulo.encode()) % 10**6:06d}"
                avisos.append(f"Sin código: {codigo} {datos}")
            if codigo in productos:
                nuevo = f"{codigo}-{articulo.split()[0]}"
                avisos.append(f"Código repetido: {codigo} {productos[codigo]} / {nuevo} {datos}")
                codigo = nuevo
            if codigo in productos:
                raise SystemExit(f"Código repetido: {codigo}")
            productos[codigo] = datos

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "ANSA"
    hoja.append(["Código", "Descripción", "Precio de lista"])
    for codigo, datos in productos.items():
        hoja.append([codigo, *datos])
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (18, 80, 18)):
        hoja.column_dimensions[columna].width = ancho
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "ANSA_normalizado.xlsx")

    print(f"{len(productos)} productos")
    print(*avisos, sep="\n")
    print("Sin precio:", ", ".join(f"{c} {d[0]}" for c, d in productos.items() if d[1] is None) or "ninguno")
    print("Renglones sin usar:", " | ".join(sobrantes))


if __name__ == "__main__":
    main()
