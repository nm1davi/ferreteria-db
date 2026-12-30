"""
Normaliza la lista en PDF de mangueras de JORGE FALCONI para el importador de "Pedidos a proveedores".

    pip install openpyxl pymupdf
    python normalizar_falconi.py LISTA.pdf --salida CARPETA

La lista no trae códigos: llevan uno interno armado con el tipo, la medida y la modalidad (DH-FAL-ROJA-1/2-MT por metro,
DH-FAL-ROJA-1/2-R15 el rollo de 15 m). SECCIONES dice qué medidas y rollos se esperan en cada una: si FALCONI cambia
algo, el script se detiene en lugar de asignar mal un precio.
"""
import argparse
import re
from pathlib import Path

import openpyxl
import pymupdf
from openpyxl.styles import Font

IMPORTE = re.compile(r"\d{1,3}(?:\. ?\d{3})*,\d\d")
METRO = "precio x metro"
# (título, renglón de medidas, aclaración de los rollos, código, descripción, [(medida del código, medida, rollos)])
SECCIONES = [
    (
        "MANGUERA “SUPER REFORZADA” (ROJA)",
        '1/2" 3/4" 1”',
        ["½” son por 25 y 50 mts", "¾” son por 25 y 50 mts", "1” son por 25 y 50 mts", "1/2” Rollo 50 Mts. Peso más de 6 Kg"],
        "ROJA",
        "MANGUERA SUPER REFORZADA roja",
        [
            ("1/2", '1/2" - el rollo de 50 m pesa más de 6 kg', "rollos de 25 y 50 m"),
            ("3/4", '3/4"', "rollos de 25 y 50 m"),
            ("1", '1"', "rollos de 25 y 50 m"),
        ],
    ),
    (
        "MANGUERA “AUTO-FLOTANTE” para PILETA *PREMIUN*",
        "25 mm. = 1” 32 mm. = 1 ¼” 38 mm. = 1 ½” 50 mm. = 2”",
        ["Rollos por 30 y 10 mts"],
        "PILETA",
        "MANGUERA AUTO-FLOTANTE PARA PILETA PREMIUM",
        [(mm, f"{mm} mm = {pulgadas}", "rollos de 30 y 10 m") for mm, pulgadas in (("25", '1"'), ("32", '1 1/4"'), ("38", '1 1/2"'), ("50", '2"'))],
    ),
    (
        "MANGUERA “CON TELA” TRENZADA (verde) Extra Reforzada",
        '1/2" 3/4" 1”',
        ["½” son por 50 mts", "¾” y 1” son por 25 mts"],
        "TELA",
        "MANGUERA CON TELA TRENZADA verde extra reforzada",
        [("1/2", '1/2"', "rollos de 50 m"), ("3/4", '3/4"', "rollos de 25 m"), ("1", '1"', "rollos de 25 m")],
    ),
    (
        "MANGUERA “PRESIÓN ROJO” 300 L.",
        "6 mm. 8 mm. 10 mm. 12mm.",
        ["son por 25 y 50 Mts"],
        "PRESION",
        "MANGUERA PRESIÓN roja 300 L.",
        [(mm, f"{mm} mm", "rollos de 25 y 50 m") for mm in ("6", "8", "10", "12")],
    ),
    (
        "“CAÑO CRISTAL” (Transparente)",
        "6x9 7x10 9 x 12 (p/nivel) 12x16 14x18 16x20",
        ["son por 50 Mts", "Para Aire Acondicionado", "SPLIT (chico-Mediano-Grande)"],
        "CRISTAL",
        "MANGUERA CAÑO CRISTAL transparente",
        [
            ("6X9", "6 x 9", "rollos de 50 m"),
            ("7X10", "7 x 10", "rollos de 50 m"),
            ("9X12", "9 x 12 para nivel", "rollos de 50 m"),
            ("12X16", "12 x 16 para aire acondicionado split chico", "rollos de 50 m"),
            ("14X18", "14 x 18 para aire acondicionado split mediano", "rollos de 50 m"),
            ("16X20", "16 x 20 para aire acondicionado split grande", "rollos de 50 m"),
        ],
    ),
    (
        "CAÑO FLEXIBLE P.V.C. (AMARILLO) PARA HIDROCARBUROS (Naftas, Gas Oil, etc.)",
        "7x11 8 x 12",
        ["son por 50 Mts"],
        "HIDRO",
        "MANGUERA CAÑO FLEXIBLE P.V.C. amarillo para hidrocarburos (naftas, gas oil, etc.)",
        [("7X11", "7 x 11", "rollos de 50 m"), ("8X12", "8 x 12", "rollos de 50 m")],
    ),
    (
        "MANG. p/ GAS c/tela",
        "Para Gas NATURAL",
        ["son por 50 Mts"],
        "GAS",
        "MANGUERA PARA GAS",
        [("TELA-1", "con tela", "rollos de 50 m"), ("NATURAL-1", "natural", "rollos de 50 m")],
    ),
]
ROLLO = re.compile(r"“ROJA” ROLLO (\S+)” X 15 METROS: \$ (" + IMPORTE.pattern + ")")


def renglones(pagina):
    """Junta de izquierda a derecha las palabras que están a la misma altura"""
    filas = []
    for x0, _, _, y1, palabra, *_ in sorted(pagina.get_text("words"), key=lambda w: (w[3], w[0])):
        if not filas or y1 - filas[-1][0] > 6:
            filas.append((y1, []))
        filas[-1][1].append((x0, palabra))
    return [" ".join(p for _, p in sorted(palabras)) for _, palabras in filas]


def numero(texto):
    return float(texto.replace(" ", "").replace(".", "").replace(",", "."))


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista en PDF de JORGE FALCONI")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    texto = "\n".join(linea for pagina in pymupdf.open(args.lista) for linea in renglones(pagina))
    if "Los precios están en pesos y por metro" not in texto:
        raise SystemExit("La lista ya no dice que los precios son en pesos y por metro")
    comienzos = [texto.find(titulo) for titulo, *_ in SECCIONES]
    if -1 in comienzos or comienzos != sorted(comienzos):
        raise SystemExit(f"Faltan secciones o cambiaron de orden: {comienzos}")

    productos = {}
    for (titulo, medidas, aclaraciones, clave, nombre, lista), desde, hasta in zip(SECCIONES, comienzos, [*comienzos[1:], len(texto)]):
        seccion = texto[desde:hasta]
        rollos = ROLLO.findall(seccion)
        falta = [t for t in (medidas, *aclaraciones) if t not in seccion]
        importes = IMPORTE.findall(ROLLO.sub("", seccion))
        if falta or len(importes) != len(lista):
            raise SystemExit(f"Cambió la sección {titulo}: falta {falta}, importes {importes}\n{seccion}")
        for (codigo, medida, largo), importe in zip(lista, importes):
            productos[f"DH-FAL-{clave}-{codigo}-MT"] = (f"{nombre} {medida} ({METRO}, {largo})", numero(importe))
        for medida, importe in rollos:
            productos[f"DH-FAL-{clave}-{medida}-R15"] = (f'{nombre} {medida}" (precio x rollo completo de 15 m)', numero(importe))

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "FALCONI"
    hoja.append(["Código", "Descripción", "Precio de lista"])
    for codigo, datos in productos.items():
        hoja.append([codigo, *datos])
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (26, 110, 18)):
        hoja.column_dimensions[columna].width = ancho
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "FALCONI_normalizado.xlsx")
    print(f"{len(productos)} productos")


if __name__ == "__main__":
    main()
