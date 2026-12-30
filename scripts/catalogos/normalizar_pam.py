"""
Normaliza la lista de precios en PDF de PAM para el importador de "Pedidos a proveedores".

    pip install openpyxl pymupdf
    python normalizar_pam.py LISTA.pdf --salida CARPETA

Copia el código (con sus ceros iniciales), la descripción del renglón y el precio, sin IVA ni descuentos.
Los títulos rojos, los carteles de ofertas y los avisos NUEVO / REINGRESO no se toman.
Los productos S/STOCK quedan sin precio. El único sin código en la lista lleva uno interno (SIN_CODIGO).
"""
import argparse
import re
from pathlib import Path

import openpyxl
import pymupdf
from openpyxl.styles import Font

PRECIO = re.compile(r"\$? ?(\d[\d.]*,\d\d)")
CODIGO = re.compile(r"\d{4}")
SIN_CODIGO = {'Soberana para Morsa 4"': "DH-PAM-0001"}
AVISO = re.compile(r"NUEVO|REINGRESO|S/STOCK|(DESCUENTO EXTRA|OFERTA|POR 1 CAJA CERRADA|POR CAJON|CERRADO - ).*", re.IGNORECASE)


def renglones(pagina):
    """Textos de la planilla agrupados por renglón; los carteles pegados encima usan otra letra u otro tamaño"""
    textos = [s for b in pagina.get_text("dict")["blocks"] for l in b.get("lines", []) for s in l["spans"]
              if s["text"].strip() and s["font"].startswith("Arial") and s["size"] < 9.6]
    for s in textos[:]:  # código y descripción en un mismo texto
        m = re.match(r"(\d{4}) +(?=\S)", s["text"])
        if m and s["bbox"][0] < 40:
            textos.append({**s, "text": s["text"][m.end():], "bbox": (45, *s["bbox"][1:])})
            s["text"] = m[1]
    filas = []
    for s in sorted(textos, key=lambda s: s["origin"][1]):
        if filas and s["origin"][1] - filas[-1][0] < 4:
            filas[-1][1].append(s)
        else:
            filas.append([s["origin"][1], [s]])
    return [sorted(f, key=lambda s: s["bbox"][0]) for _, f in filas]


def leer(ruta):
    """Productos [código, descripción, precio] y renglones con importe pero sin código"""
    productos, sueltos = [], []
    for pagina in pymupdf.open(ruta):
        for fila in renglones(pagina):
            textos = [s["text"] for s in fila]
            interno = SIN_CODIGO.get(textos[0].strip())
            if interno:
                fila.insert(0, {**fila[0], "text": interno, "bbox": (0, 0, 0, 0)})
                textos.insert(0, interno)
            codigo = textos[0].strip()
            precio = PRECIO.fullmatch(textos[-1].strip())
            if fila[0]["bbox"][0] > 40 or not (interno or CODIGO.fullmatch(codigo)):
                if precio:
                    sueltos.append((pagina.number + 1, " ".join("".join(textos).split())))
                continue
            partes = textos[1:-1] if precio else textos[1:]
            descripcion, anterior = "", None
            for s in fila[1:1 + len(partes)]:
                if AVISO.fullmatch(s["text"].strip()):
                    continue
                junto = anterior is not None and s["bbox"][0] - anterior < 1.5
                descripcion += ("" if junto else " ") + s["text"]
                anterior = s["bbox"][2]
            valor = float(precio[1].replace(".", "").replace(",", ".")) if precio else None
            productos.append((codigo, " ".join(descripcion.split()), valor, pagina.number + 1))
    return productos, sueltos


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("lista")
    ap.add_argument("--salida", default=".")
    args = ap.parse_args()
    productos, sueltos = leer(args.lista)

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "PAM"
    hoja.append(["Código", "Descripción", "Precio de lista"])
    for codigo, descripcion, precio, _ in productos:
        hoja.append([codigo, descripcion, precio])
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (12, 95, 18)):
        hoja.column_dimensions[columna].width = ancho
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "PAM_normalizado.xlsx")

    codigos = [p[0] for p in productos]
    print(len(productos), "productos;", sum(p[2] is None for p in productos), "sin precio; repetidos:", sorted({c for c in codigos if codigos.count(c) > 1}))
    print("Importes sin código:", *sueltos, sep="\n  ")


if __name__ == "__main__":
    main()
