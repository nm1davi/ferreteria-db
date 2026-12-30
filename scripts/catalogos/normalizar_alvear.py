"""
Normaliza la lista en PDF de Tornillos ALVEAR ("Presentación Bolsa") para el importador de "Pedidos a proveedores".

    pip install openpyxl pymupdf
    python normalizar_alvear.py LISTA.pdf --salida CARPETA

Toma el precio por bolsa ($ x Bols.), sin dividirlo por las unidades y sin IVA ni descuentos. No usa el encastre.
Un producto con varias bolsas va una vez por bolsa, con las unidades al final del código (13202-100, 13202-300);
dos bolsas con las mismas unidades y el mismo precio son una sola. Si la lista usa un mismo código en dos tablas,
se agrega el modelo de la tabla (0630-TAS y 0630-TADK).
"""
import argparse
import re
from collections import Counter, defaultdict
from pathlib import Path

import openpyxl
import pymupdf
from openpyxl.styles import Font


def limpiar(medida):
    """Saca los paréntesis vacíos o que repiten la medida, y una comilla suelta al principio"""
    medida = re.sub(r'^"(?=\d)', "", medida.replace("()", "").strip())
    m = re.fullmatch(r"(.+?) \((.+)\)", medida)
    return m[1] if m and m[1] == m[2] else "" if medida == "-" else medida


def leer(ruta):
    """Un registro por código, con sus bolsas [(unidades, precio)]"""
    productos = []
    for pagina in pymupdf.open(ruta):
        palabras = pagina.get_text("words")
        celdas = {tuple(round(v, 1) for v in it[1]) for d in pagina.get_drawings() for it in d["items"]
                  if it[0] == "re" and it[1].width > 30 and it[1].height > 8}

        def texto(c):
            ws = [w for w in palabras if c[0] < (w[0] + w[2]) / 2 < c[2] and c[1] < (w[1] + w[3]) / 2 < c[3]]
            return " ".join(w[4] for w in sorted(ws, key=lambda w: (round(w[1] / 4), w[0])))

        celdas = [(*c, texto(c)) for c in celdas]
        cabeceras = sorted((c for c in celdas if c[4] == "Código"), key=lambda c: c[1])
        for n, cab in enumerate(cabeceras):
            tope = max([c[3] for c in celdas if c[3] < cab[1] - 20], default=0)
            fin = cabeceras[n + 1][1] if n + 1 < len(cabeceras) else 9999
            # modelo y título: los dos últimos renglones de texto entre la tabla anterior y esta
            renglones = defaultdict(list)
            for w in palabras:
                if tope < w[1] < cab[1] - 5:
                    renglones[round(w[3])].append(w)
            modelo, titulo = [" ".join(w[4] for w in sorted(renglones[y], key=lambda w: w[0])) for y in sorted(renglones)][-2:]
            columnas = sorted((c for c in celdas if c[4] in ("Diametro", "Largo", "Unid.", "Kg", "$ x Bols.", "$ x Bolsa") and abs(c[3] - cab[3]) < 2), key=lambda c: c[0])
            for cod in sorted((c for c in celdas if abs(c[0] - cab[0]) < 2 and cab[3] - 2 < c[1] < fin and c[4]), key=lambda c: c[1]):
                y = (cod[1] + cod[3]) / 2
                valores = [next((c[4] for c in celdas if c[0] < (k[0] + k[2]) / 2 < c[2] and c[1] < y < c[3]), "") for k in columnas]
                medidas = [limpiar(v) for v, k in zip(valores, columnas) if k[4] in ("Diametro", "Largo")]
                resto = [v for v, k in zip(valores, columnas) if k[4] not in ("Diametro", "Largo")]
                assert len(resto) == 6, (pagina.number + 1, cod, columnas)
                bolsas = []
                for unidades, precio in zip(resto[::2], resto[1::2]):
                    if re.fullmatch(r"[\d.]+,\d\d", precio):
                        bolsa = (unidades, float(precio.replace(".", "").replace(",", ".")))
                        if bolsa not in bolsas:
                            bolsas.append(bolsa)
                productos.append({"pagina": pagina.number + 1, "codigo": cod[4], "modelo": modelo, "titulo": titulo,
                                  "medido": "kg" if any(k[4] == "Kg" for k in columnas) else "unid.", "medida": " x ".join(m for m in medidas if m),
                                  "bolsas": bolsas, "unidades": next((u for u in resto[::2] if re.fullmatch(r"\d+", u)), "")})
    return productos


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("lista")
    ap.add_argument("--salida", default=".")
    args = ap.parse_args()
    productos = leer(args.lista)
    veces = Counter(p["codigo"] for p in productos)
    filas, avisos = [], []
    for p in productos:
        codigo = p["codigo"]
        if veces[codigo] > 1:
            codigo += "-" + p["modelo"]
            avisos.append(codigo)
        tornillo = "Tornillo " if p["titulo"].startswith("Alvear") else ""
        modelo = "" if p["modelo"] in p["titulo"].split() else f" {p['modelo']}"
        texto = f"{tornillo}{p['titulo']}{modelo} - {p['medida']}"
        for unidades, precio in p["bolsas"] or [(p["unidades"], None)]:
            if precio and not unidades:
                avisos.append(f"{codigo}: precio sin unidades")
            filas.append((f"{codigo}-{unidades}" if len(p["bolsas"]) > 1 else codigo, texto + (f" ({unidades} {p['medido']})" if unidades else ""), precio))
    assert len({f[0] for f in filas}) == len(filas), "hay códigos repetidos"

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "ALVEAR"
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
    libro.save(salida / "ALVEAR_normalizado.xlsx")
    print(len(productos), "productos;", len(filas), "renglones;", sum(f[2] is None for f in filas), "sin precio")
    print("Avisos:", *avisos, sep="\n  ")


if __name__ == "__main__":
    main()
