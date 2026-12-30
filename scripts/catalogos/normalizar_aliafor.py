"""
Normaliza la lista en PDF de ALIAFOR para el importador de "Pedidos a proveedores".

    pip install openpyxl pymupdf
    python normalizar_aliafor.py LISTA.pdf --salida CARPETA

El PDF sale de un Excel: cada celda es un texto con su posición. Cada importe marca un producto, y su código,
unidad y descripción son los textos de esas columnas más cercanos en altura. SECCIONES dice cómo se suma el
título de cada sección a la descripción sin repetir palabras. Los textos que no se usaron se muestran al final.
"""
import argparse
import re
from collections import Counter
from pathlib import Path

import openpyxl
import pymupdf
from openpyxl.styles import Font


def anteponer(titulo, salvo=None, quitar=None):
    """Título + descripción, salvo que esta ya lo diga. `quitar`: lo que repetiría al título"""

    def armar(texto):
        if salvo and re.search(salvo, texto, re.IGNORECASE):
            return texto
        return f"{titulo} {re.sub(quitar, '', texto, count=1, flags=re.IGNORECASE) if quitar else texto}"

    return armar


def cambiar(patron, reemplazo):
    return lambda texto: re.sub(patron, reemplazo, texto, count=1, flags=re.IGNORECASE)


def puntas_y_vasos(texto):
    if re.match(r"SET \d+ PIEZAS", texto):
        return f"PUNTAS {texto}"
    return texto if re.search("PUNTAS|VASOS", texto, re.IGNORECASE) else f"PUNTA {texto}"


def tal_cual(texto):
    return texto


# Son discos aunque la lista no lo diga, y quien hace el pedido los busca por esa palabra
DISCO = re.compile(r'(\d[\d.]*" ?TURBO|Láser|Super Turbo|Stone Fire|Turbo|Dekton|Contínuo|Segmentado|Brazing|Granito|Flap|Chaupint)\b')


def CONCRETO(texto):
    return f"{'DISCOS' if texto.startswith('Placa') else 'DISCO'} PARA PAVIMENTOS Y CONCRETO - {texto}"


CORONAS = anteponer("CORONAS PARA PERFORACIÓN DIAMANTADA -")
SECCIONES = {
    "": tal_cual,  # las dos primeras páginas no tienen título
    "Discos Metal / Madera": tal_cual,
    "Copas Diamantadas": anteponer("COPA"),
    "DISCOS CARBURO DE TUNGSTENO - TCT": tal_cual,
    "DISCOS CARBURO DE TUNGSTENO PARA MADERA - TCT": anteponer("DISCO CARBURO DE TUNGSTENO PARA MADERA - TCT"),
    "DISCOS CARBURO DE TUNGSTENO PARA ALUMINIO - TCT-A": anteponer("DISCO CARBURO DE TUNGSTENO PARA ALUMINIO - TCT-A"),
    "DISCOS CARBURO DE TUNGSTENO ESPECIALES": anteponer("DISCO CARBURO DE TUNGSTENO ESPECIAL -", quitar="^DISCO "),
    "Brocas y copas": tal_cual,
    "Linea Estándar": anteponer("LÍNEA ESTÁNDAR -"),
    "Linea Profesional": anteponer("LÍNEA PROFESIONAL -"),
    "Linea Pavimento": anteponer("LÍNEA PAVIMENTO -"),
    "PUNTAS Y VASOS": puntas_y_vasos,
    "Sierracopa - Giro Standard": anteponer("SIERRACOPA GIRO STANDARD -", "Copa Giro", " - Giro Standard$"),
    "Sierracopa - Giro Extra": anteponer("SIERRACOPA GIRO EXTRA -", "Copa Giro"),
    "Sierracopa - Giro Triplex": anteponer("SIERRACOPA GIRO TRIPLEX -", "Copa Giro|UNIVERSAL GIRO"),
    "Copa Percusión": anteponer("COPA PERCUSIÓN -", "Copa Percusion"),
    "Copa Percusión Extra": lambda t: cambiar("^Copa Extra", "Copa Percusión Extra")(t)
    if t.startswith("Copa Extra")
    else f"COPA PERCUSIÓN EXTRA - {t}",
    "Brocas y Cinceles - Widia y SDS PLUS": tal_cual,
    "Brocas y Cinceles SDS PLUS": cambiar("^Cincel Plus", "Cincel SDS Plus"),
    "Brocas y Cinceles - SDS MAX / HEX": cambiar("^(Broca|Cincel) Max", r"\1 SDS Max"),
    "Discos de Corte y Desbaste": tal_cual,
    "Flaps - Base Fibra y Base Plastica": tal_cual,
    "Esponjas Abrasivas - Pads y Blocks": tal_cual,
    "PRESENTACION CARTON EXHIBIDOR 4 UNIDADES": lambda t: f"{t} - Cartón exhibidor",
    "PRESENTACION CARTON EXHIBIDOR 3 UNIDADES": lambda t: f"{t} - Cartón exhibidor",
    "PRESENTACION BOLSA 5 UNIDADES": lambda t: f"{t} - Bolsa",
    "Pulido y Terminación": anteponer("PULIDO Y TERMINACIÓN -"),
    "Cepillos Metálicos": tal_cual,
    "CEPILLOS RIZADOS": lambda t: cambiar("^CEPILLO", "CEPILLO METÁLICO" + ("" if "RIZADO" in t else " RIZADO"))(t),
    "CEPILLOS TRENZADOS": cambiar("^CEPILLO", "CEPILLO METÁLICO"),
    "SOLDADORAS": anteponer("SOLDADORAS -", "SOLDADORA"),
    "Pinceles / Rodillos": tal_cual,
    "Espátulas / Accesorios": tal_cual,
    "DISCOS PARA PIEDRAS": anteponer("DISCO PARA PIEDRAS -"),
    "Discos Especiales": anteponer("DISCO ESPECIAL -", quitar="^Disco "),
    "Pads Pulido Diamante": anteponer("PADS PULIDO DIAMANTE -"),
    "Discos para Pavimentos y Concreto": CONCRETO,
    "Coronas para Perforacion Diamantada": CORONAS,
    "Discos Especiales / Brocas Diamantadas": cambiar("para Broca", "para Broca Diamantada"),
    "Brocas Diamantadas": lambda t: cambiar("para Broca", "para Broca Diamantada")(t)
    if re.search("para Broca|Corona", t)
    else f"BROCAS DIAMANTADAS - {t}",
}
ENCABEZADO = re.compile(r"IMAGEN|ARTÍCULO|DESCRIPCIÓN|Unidad( de)?|(de )?Venta|Unidades|PRECIO LISTA|\(SIN IVA\)|En Pesos|\$|30,24")
IMPORTE = re.compile(r"\d{1,3}(\.\d{3})*")


def textos(pagina, columnas=None):
    """(altura, izquierda, derecha, texto) de cada celda. `columnas`: separa un código pegado a su descripción"""
    for bloque in pagina.get_text("rawdict")["blocks"]:
        for linea in bloque.get("lines", []):
            letras = [c for tramo in linea["spans"] for c in tramo["chars"]]
            cortes = [0, len(letras)]
            if columnas and letras and abs(letras[0]["bbox"][0] - columnas[0]) < 4:
                cortes[1:1] = [n for n, c in enumerate(letras) if c["c"].strip() and abs(c["bbox"][0] - columnas[1]) < 1.5][:1]
            for desde, hasta in zip(cortes, cortes[1:]):
                celda = letras[desde:hasta]
                texto = " ".join("".join(c["c"] for c in celda).split())
                if texto:
                    yield (linea["bbox"][1] + linea["bbox"][3]) / 2, celda[0]["bbox"][0], celda[-1]["bbox"][2], texto


def leer_pagina(pagina, seccion, sobrantes):
    celdas = sorted(textos(pagina))
    importes = [c for c in celdas if c[1] > 525 and IMPORTE.fullmatch(c[3])]
    if not importes:
        sobrantes += [f"p{pagina.number + 1}: {c[3]}" for c in celdas]
        return [], seccion
    # Las columnas alineadas a la izquierda empiezan siempre en el mismo lugar
    comienzos = Counter(round(c[1]) for c in celdas if c[1] < 440)
    columna_codigo, columna_descripcion = sorted(x for x, n in comienzos.most_common(2))
    celdas = sorted(textos(pagina, (columna_codigo, columna_descripcion)))
    filas = [{"y": y, "precio": int(t.replace(".", "")), "codigo": [], "unidad": [], "descripcion": []} for y, _, _, t in importes]
    titulos = []
    for celda in celdas:
        y, x0, x1, texto = celda
        fila = min(filas, key=lambda f: abs(f["y"] - y))
        cerca = abs(fila["y"] - y) < 22
        if celda in importes or ENCABEZADO.fullmatch(texto):
            continue
        if texto in SECCIONES:
            titulos.append((y, texto))
        elif cerca and abs(x0 - columna_codigo) < 4:
            fila["codigo"].append(texto)
        elif cerca and x0 > 440 and re.fullmatch(r"\d+", texto):
            fila["unidad"].append(int(texto))
        elif cerca and x0 > columna_descripcion - 4:
            fila["descripcion"].append(texto)
        else:
            sobrantes.append(f"p{pagina.number + 1}: {texto}")
    productos = []
    for fila in filas:
        if len(fila["codigo"]) != 1 or len(fila["unidad"]) != 1 or not fila["descripcion"]:
            raise SystemExit(f"Fila incompleta en la página {pagina.number + 1}: {fila}")
        propia = [t for y, t in titulos if y < fila["y"]]
        productos.append((fila, propia[-1] if propia else seccion))
    return productos, titulos[-1][1] if titulos else seccion


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista en PDF de ALIAFOR")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    productos, seccion, sobrantes, repetidos = {}, "", [], []
    for pagina in pymupdf.open(args.lista):
        filas, seccion = leer_pagina(pagina, seccion, sobrantes)
        for fila, titulo in filas:
            codigo = fila["codigo"][0]
            if not re.search(r"\d", codigo):
                codigo = codigo.replace(" ", "-")  # con espacios y sin números el importador lo rechaza
            texto = " ".join(fila["descripcion"])
            descripcion = SECCIONES[titulo](texto)
            if DISCO.match(texto) and "DISCO" not in descripcion.upper():
                descripcion = SECCIONES[titulo](f"Disco {texto}")
            unidad = fila["unidad"][0]
            if unidad > 1:
                # Algunas ya la traen escrita: "- 50mm - 10U", "- Pack de 5 unidades"
                descripcion = re.sub(rf" ?- ?(Pack de )?{unidad} ?U(nidades)?\b", "", descripcion, flags=re.IGNORECASE)
                descripcion += f" (x {unidad} unid.)"
            datos = (descripcion, fila["precio"])
            if codigo in productos:
                repetidos.append(f"{codigo}: {productos[codigo]} / {datos}")
            else:
                productos[codigo] = datos

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "ALIAFOR"
    hoja.append(["Código", "Descripción", "Precio de lista"])
    for codigo, datos in productos.items():
        hoja.append([codigo, *datos])
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (22, 110, 18)):
        hoja.column_dimensions[columna].width = ancho
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "ALIAFOR_normalizado.xlsx")

    print(f"{len(productos)} productos")
    print("Repetidos, queda el primero:", *repetidos or ["ninguno"], sep="\n  ")
    print("Textos sin usar:", *sobrantes, sep="\n  ")


if __name__ == "__main__":
    main()
