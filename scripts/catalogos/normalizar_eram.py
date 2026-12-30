"""
Normaliza las listas en PDF de ERAM DISTRIBUCIONES para el importador de "Pedidos a proveedores".

    pip install openpyxl pymupdf
    python normalizar_eram.py LISTA_1.pdf LISTA_2.pdf --dolar 1655 --salida CARPETA

Toma el precio de la columna UNITARIO: los que están en dólares se pasan a pesos y los que están en pesos quedan igual.
Si un producto está en más de una lista vale el de la lista de número más alto, que es la más nueva.
Los precios "Consultar" quedan vacíos.
"""
import argparse
import re
from collections import Counter
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import openpyxl
import pymupdf
from openpyxl.styles import Font

PRECIO = re.compile(r"(u\$s|us\$|\$) ?([\d.]+,\d\d)", re.IGNORECASE)


def lineas(pagina):
    """Alturas de las líneas que separan renglones (cruzan la columna del código) y posición de las que separan columnas"""
    renglones, columnas = set(), Counter()
    for dibujo in pagina.get_drawings():
        for tipo, *puntos in dibujo["items"]:
            if tipo not in ("l", "re"):
                continue
            r = pymupdf.Rect(puntos[0], puntos[1]).normalize() if tipo == "l" else puntos[0]
            if r.height < 2 and r.x0 < 30 and r.x1 > 55:
                renglones.add(round((r.y0 + r.y1) / 2, 1))
            elif r.width < 2 and r.height > 5:
                columnas[round((r.x0 + r.x1) / 2)] += 1
    return sorted(renglones), sorted(x for x in columnas if 30 < x < 550)


def leer_pagina(pagina):
    """Celdas [código, producto, unitario] de cada renglón que tiene código"""
    renglones, columnas = lineas(pagina)
    if len(columnas) != 3:
        return
    palabras, con_unitario = pagina.get_text("words"), True
    for arriba, abajo in zip(renglones, renglones[1:]):
        celdas = [[] for _ in range(4)]
        for x0, y0, x1, y1, palabra, *orden in palabras:
            if arriba < (y0 + y1) / 2 < abajo:
                celdas[sum((x0 + x1) / 2 > c for c in columnas)].append((round(y0 / 3), x0, palabra))
        codigo, producto, unitario, _ = (" ".join(p for *_, p in sorted(celda)) for celda in celdas)
        if codigo == "CÓDIGO":
            con_unitario = unitario == "UNITARIO"
        elif codigo and producto and re.search(r"\d", codigo):
            yield codigo, producto, unitario if con_unitario else ""


def leer_lista(ruta, dolar):
    documento = pymupdf.open(ruta)
    numero = int(re.search(r"Nº (\d+)", documento[0].get_text())[1])
    productos = []
    for pagina in documento:
        for codigo, producto, unitario in leer_pagina(pagina):
            partes = PRECIO.fullmatch(unitario)
            if not partes and unitario not in ("Consultar", ""):
                raise SystemExit(f"Precio con otro formato en la lista {numero}: {codigo} “{unitario}”")
            importe = Decimal(partes[2].replace(".", "").replace(",", ".")) if partes else None
            moneda = "" if not partes else "$" if partes[1] == "$" else "USD"
            if moneda == "USD":
                importe = (importe * dolar).quantize(Decimal("0.01"), ROUND_HALF_UP)
            productos.append({"codigo": codigo, "descripcion": producto, "precio": importe, "moneda": moneda, "lista": numero})
    return numero, productos


def main():
    opciones = argparse.ArgumentParser(description="Normaliza las listas en PDF de ERAM DISTRIBUCIONES")
    opciones.add_argument("listas", nargs="+")
    opciones.add_argument("--dolar", type=Decimal, required=True, help="pesos por dólar")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    productos, repetidos = {}, []
    for numero, lista in sorted((leer_lista(ruta, args.dolar) for ruta in args.listas), key=lambda x: -x[0]):
        print(f"Lista {numero}: {len(lista)} renglones")
        for p in lista:
            clave = p["codigo"].lstrip("0")  # un mismo código figura con y sin el cero inicial
            if clave in productos:
                repetidos.append((productos[clave], p))
            else:
                productos[clave] = p

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "ERAM"
    hoja.append(["Código", "Descripción", "Precio de lista"])
    for p in productos.values():
        hoja.append([p["codigo"], p["descripcion"], None if p["precio"] is None else float(p["precio"])])
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (14, 130, 18)):
        hoja.column_dimensions[columna].width = ancho
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "ERAM_normalizado.xlsx")

    print(f"{len(productos)} productos:", dict(Counter((p["lista"], p["moneda"] or "sin precio") for p in productos.values())))
    print("Repetidos entre listas:", sum(a["lista"] != b["lista"] for a, b in repetidos))
    for a, b in repetidos:
        if a["lista"] == b["lista"] or a["codigo"] != b["codigo"]:
            print("  Repetido:", *(f"{x['lista']} {x['codigo']} {x['descripcion'][:70]} {x['precio']}" for x in (a, b)), sep=" | ")
    print("Sin precio:", *(f"  {p['lista']} {p['codigo']} {p['descripcion'][:80]}" for p in productos.values() if p["precio"] is None), sep="\n")


if __name__ == "__main__":
    main()
