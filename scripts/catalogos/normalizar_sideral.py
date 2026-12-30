"""
Normaliza la lista de precios en PDF de SIDERAL para el importador de "Pedidos a proveedores".

    pip install openpyxl pymupdf
    python normalizar_sideral.py LISTA.pdf --salida CARPETA

Un producto por diámetro: código ITEM-diámetro y el precio de la columna PRECIO KG, tal cual (por kilo, sin IVA).
La presentación sólo se usa cuando hace falta para distinguir: si un ítem repite el diámetro con otro precio
(va en el código y en la descripción) o si dos ítems quedarían con la misma descripción (va en la descripción).
"""
import argparse
import re
from collections import Counter
from pathlib import Path

import openpyxl
import pymupdf
from openpyxl.styles import Font

TIPOS = [("POR PROCESO", "PROCESO"), ("PROTECCION", "PROTECCIÓN")]
SIGLAS = {"MIG", "TIG"}


def tipo_de(titulo):
    """"ELECTRODOS CELULÓSICOS" -> "Electrodo celulósico" (en singular la primera parte)"""
    for a, b in TIPOS:
        titulo = titulo.replace(a, b)
    palabras, singular, salida = titulo.split(), True, []
    for p in palabras:
        if p in ("PARA", "DE", "BASE", "CON", "SIN"):
            singular = False
        t = p if p in SIGLAS else p.lower()
        if singular:
            t = re.sub(r"(?<=[aeiou])s$", "", re.sub(r"(?<=[aeiou]r)es$", "", t))
        salida.append(t)
    return " ".join(salida).capitalize().replace(" mig", " MIG").replace(" tig", " TIG")


def leer(ruta):
    productos, tipo, item = [], "", None
    for pagina in pymupdf.open(ruta):
        lineas = {round((r.y0 + r.y1) / 2, 1) for d in pagina.get_drawings() for t, *q in d["items"] if t in ("l", "re")
                  for r in [pymupdf.Rect(q[0], q[1]).normalize() if t == "l" else q[0]] if r.height < 2 and r.x0 < 250 and r.x1 > 330}
        palabras, filas = pagina.get_text("words"), []
        for w in sorted(palabras, key=lambda w: (w[1] + w[3]) / 2):
            y = (w[1] + w[3]) / 2
            if filas and y - filas[-1][0] < 4:
                filas[-1][1].append(w)
            else:
                filas.append([y, [w]])

        def presentacion(y):
            arriba = max((l for l in lineas if l < y), default=0)
            abajo = min((l for l in lineas if l > y), default=9999)
            celda = " ".join(w[4] for w in palabras if 218 < w[0] < 360 and arriba < (w[1] + w[3]) / 2 < abajo)
            m = re.search(r"(\d+) ?kgs?", celda, re.IGNORECASE)
            return m[1] if m else None

        for y, fila in filas:
            fila.sort(key=lambda w: w[0])
            texto = " ".join(w[4] for w in fila)
            if texto.startswith("Planta"):
                break
            if re.match(r"(ELECTRODOS|ALAMBRES) ", texto):
                tipo, item = tipo_de(texto), None
                continue
            if fila[0][0] < 100 and fila[0][4].isdigit():
                item = {"numero": fila[0][4], "tipo": tipo, "datos": [], "hh": ""}
                fila = fila[1:]
            if not item:
                continue
            datos = " ".join(w[4] for w in fila if w[0] < 218)
            if datos == "H/H":
                item["hh"] = datos
            elif datos and not re.match(r"(CA|CC) ?(y|\()", datos):
                item["datos"].append(datos)
            diametro = next((w[4] for w in fila if 360 < w[0] < 440 and re.fullmatch(r"\d\.\d+", w[4])), None)
            precio = next((w[4] for w in fila if w[0] >= 440), None)
            if diametro:
                productos.append({"item": item, "diametro": diametro, "hh": item["hh"], "kilos": presentacion(y),
                                  "precio": float(precio.replace(".", "").replace(",", ".")) if precio else None})
    return productos


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("lista")
    ap.add_argument("--salida", default=".")
    args = ap.parse_args()
    productos = leer(args.lista)
    for p in productos:
        i = p["item"]
        p["codigo"] = f"{i['numero']}-{p['diametro']}"
        datos = [d for d in i["datos"] if d.lower() not in i["tipo"].lower()]
        p["descripcion"] = " - ".join([f"{i['tipo']} {datos[0]}", *datos[1:], *([p["hh"]] if p["hh"] else []), f"{p['diametro']} mm"])
    codigos, textos = Counter(p["codigo"] for p in productos), Counter(p["descripcion"] for p in productos)
    repetidos = {p["descripcion"] for p in productos if textos[p["descripcion"]] > 1 or codigos[p["codigo"]] > 1}
    filas = []
    for p in productos:
        if codigos[p["codigo"]] > 1:
            p["codigo"] += f"-{p['kilos']}KG" + ("-HH" if p["hh"] else "")
        if p["descripcion"] in repetidos:
            p["descripcion"] += f" - presentación {p['kilos']} kg"
        filas.append((p["codigo"], p["descripcion"], p["precio"]))
    assert len({f[0] for f in filas}) == len(filas), "hay códigos repetidos"

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "SIDERAL"
    hoja.append(["Código", "Descripción", "Precio de lista"])
    for f in filas:
        hoja.append(f)
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (18, 115, 18)):
        hoja.column_dimensions[columna].width = ancho
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "SIDERAL_normalizado.xlsx")
    print(len(filas), "productos;", sum(f[2] is None for f in filas), "sin precio")


if __name__ == "__main__":
    main()
