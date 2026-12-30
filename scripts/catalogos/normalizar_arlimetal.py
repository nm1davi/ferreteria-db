"""
Normaliza la lista de precios de ARLIMETAL para el importador de "Pedidos a proveedores".

    pip install openpyxl
    python normalizar_arlimetal.py LISTA.xlsx --salida CARPETA

La lista trae tablas cruzadas (diámetro e hilos arriba, largo a la izquierda): cada celda con precio es un producto.
Genera dos archivos:
  ARLIMETAL_normalizado.xlsx  Código | Descripción | Precio de lista. Es el que se importa.
  ARLIMETAL_control.xlsx      Celda de origen de cada producto y datos para revisar. No se importa.

El precio es el original, por 100 unidades, sin IVA ni descuentos.
ARLIMETAL no tiene códigos. Los internos se arman con las medidas, así que el mismo producto recibe siempre el mismo:
  DH-ARL-CW-1/8-40-5/8 = cilíndrica BSW, 1/8", 40 hilos, 5/8" de largo. "1.1/4" es 1 1/4 y "22_24" es "22-24".
"""
import argparse
import posixpath
import re
import zipfile
from collections import Counter
from datetime import datetime
from fractions import Fraction
from pathlib import Path
from xml.etree import ElementTree

import openpyxl
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter

# Título de la tabla → (letra del código, descripción)
TIPOS = [
    (r"llaves .*hexágono", "L", "Llave Allen brazo corto acero"),
    (r"cil[ií]ndrica .*acero automotor", "A", "Tornillo Allen cilíndrico acero automotor"),
    (r"sin cabeza .*acero", "S", "Tornillo Allen sin cabeza acero"),
    (r"cabeza fresada .*acero", "F", "Tornillo Allen cabeza fresada acero"),
    (r"cabeza bot[oó]n .*acero", "B", "Tornillo Allen cabeza botón acero"),
    (r"cabeza cil[ií]ndrica .*acero", "C", "Tornillo Allen cilíndrico acero"),
]
# Rosca indicada en el título → (letra del código, descripción, si las medidas son en pulgadas)
ROSCAS = [
    (r"rosca B\.S\.W y UNC", "W", " rosca BSW/UNC", True),
    (r"rosca B\.S\.W", "W", " rosca BSW", True),
    (r"rosca UNF- ?SAE", "F", " rosca UNF-SAE", True),
    (r"rosca MA\b", "M", " rosca MA", False),
]
PRESENTACION = "(100 unidades)"


def limpiar(valor):
    return re.sub(r"\s+", " ", str(valor if valor is not None else "")).strip()


def medida(celda):
    """Excel guardó las fracciones como fechas: 3/8 es el 3 de agosto y 5/16, mayo de 2016. Se leen por su formato."""
    valor = celda.value
    if isinstance(valor, datetime):
        if celda.number_format == "d/m":
            return f"{valor.day}/{valor.month}"
        if celda.number_format == "m/yy" and valor.day == 1:
            return f"{valor.month}/{valor.year % 100}"
        raise SystemExit(f"Medida guardada como fecha con otro formato en {celda.parent.title}!{celda.coordinate}")
    if isinstance(valor, float) and not valor.is_integer():
        fraccion = Fraction(valor).limit_denominator(64)
        entero, resto = divmod(fraccion.numerator, fraccion.denominator)
        return f"{entero} {resto}/{fraccion.denominator}".removeprefix("0 ")
    if isinstance(valor, (int, float)):
        return str(int(valor))
    texto = re.sub(r"[\"¨]", "", limpiar(valor)).replace(",", ".")
    return re.sub(r"\s*-\s*", "-", texto).strip()


def hilos(celda):
    """ "12-13 H" → "12-13"; "P 0,50" o "Paso 1.25" → "0.50", "1.25" """
    texto = limpiar(celda.value).replace(",", ".")
    partes = re.fullmatch(r"(?:P|Paso) *([\d.]+(?:-[\d.]+)?)|(\d+(?:-\d+)?) *H", texto)
    if not partes:
        raise SystemExit(f"No se entienden los hilos “{texto}” en {celda.parent.title}!{celda.coordinate}")
    return partes[1] or partes[2]


def en_codigo(texto):
    texto = re.sub(r"(\.\d*?)0+(?=-|$)", r"\1", texto)  # 0.50 → 0.5; 1.00 → 1.
    return re.sub(r"\.(?=-|$)", "", texto).replace("-", "_").replace(" ", ".")


def textos_dibujados(ruta):
    """{hoja: texto de sus cuadros}: en algunas hojas el título de la tabla no está en una celda"""
    with zipfile.ZipFile(ruta) as archivo:

        def relaciones(parte):
            nombre = posixpath.join(posixpath.dirname(parte), "_rels", posixpath.basename(parte) + ".rels")
            if nombre not in archivo.namelist():
                return {}
            base = posixpath.dirname(parte)
            return {
                r.get("Id"): posixpath.normpath(posixpath.join("/" + base, r.get("Target"))).lstrip("/")
                for r in ElementTree.fromstring(archivo.read(nombre))
                if r.get("TargetMode") != "External"
            }

        destinos = relaciones("xl/workbook.xml")
        textos = {}
        for hoja in ElementTree.fromstring(archivo.read("xl/workbook.xml")).iter():
            if not hoja.tag.endswith("}sheet"):
                continue
            parte = destinos[next(v for k, v in hoja.attrib.items() if k.endswith("}id"))]
            dibujos = [d for d in relaciones(parte).values() if re.search(r"drawings/drawing\d+\.xml$", d)]
            textos[hoja.get("name")] = limpiar(
                " ".join(t.text or "" for d in dibujos for t in ElementTree.fromstring(archivo.read(d)).iter() if t.tag.endswith("}t"))
            )
        return textos


def leer_hoja(hoja, dibujado, revisar):
    """Productos de la tabla de una hoja y celdas numéricas que no son ni medidas ni precios"""
    filas = [f for f in hoja.iter_rows() if any(limpiar(c.value) for c in f)]
    inicio = next((i for i, f in enumerate(filas) if re.match(r"Di[aá]metro|Paso$|Entre Caras", limpiar(f[0].value))), None)
    if inicio is None:
        raise SystemExit(f"No se reconoce la tabla de la hoja “{hoja.title}”")
    en_celdas = limpiar(" ".join(str(c.value) for f in filas[:inicio] for c in f if c.value is not None))
    titulo = en_celdas if re.search("hexágono", en_celdas, re.I) else dibujado
    tipo = next((t for t in TIPOS if re.search(t[0], titulo, re.I)), None)
    if not tipo or not re.search(r"precios? por 100 unidades", titulo, re.I):
        raise SystemExit(f"No se reconoce el tipo de producto o la presentación en la hoja “{hoja.title}”: {titulo[:120]}")
    _, letra, nombre = tipo
    encabezado, cuerpo = filas[inicio], filas[inicio + 1 :]
    productos, usadas = [], set()

    def agregar(celda, codigo, descripcion, detalle=""):
        usadas.add(celda.coordinate)
        if not isinstance(celda.value, (int, float)) or celda.value <= 0:
            revisar.append(("Precio que no es un número válido: no se importa", hoja.title, celda.coordinate, limpiar(celda.value)))
            return
        productos.append(
            {
                "codigo": f"DH-ARL-{codigo}",
                "descripcion": f"{descripcion} {PRESENTACION}",
                "precio": celda.value,
                "hoja": hoja.title,
                "celda": celda.coordinate,
                "detalle": detalle,
            }
        )

    if letra == "L":
        pulgadas = "Pulgadas" in en_celdas
        columna = next(i for i, c in enumerate(encabezado) if re.match("Precio", limpiar(c.value)))
        for fila in cuerpo:
            ancho = medida(fila[0])
            usos = [
                f"{limpiar(encabezado[i].value)}: {medida(fila[i])}" for i in range(1, columna) if limpiar(fila[i].value)
            ]
            texto = f'{ancho}"' if pulgadas else f"{ancho} mm"
            agregar(fila[columna], f"L{'P' if pulgadas else 'M'}-{en_codigo(ancho)}", f"{nombre} {texto}", "; ".join(usos))
    elif letra == "A":
        for fila in cuerpo:
            paso, (diametro, largo) = medida(fila[0]), re.split(r" ?x ?", limpiar(fila[1].value))
            uso = limpiar(fila[2].value)
            agregar(
                fila[3],
                f"AU-{diametro}-{en_codigo(paso)}-{largo}",
                f"{nombre} M{diametro} paso {paso} x {largo} mm - {uso}",
                uso,
            )
    else:
        rosca = next((r for r in ROSCAS if re.search(r[0], titulo, re.I)), None)
        if rosca:
            _, letra_rosca, texto_rosca, pulgadas = rosca
        elif re.search("Paso", limpiar(cuerpo[0][1].value)):  # especiales: sin tipo de rosca, con el paso en mm
            letra_rosca, texto_rosca, pulgadas = "E", " especial", False
            revisar.append(("La tabla no indica el tipo de rosca, solo el paso", hoja.title, encabezado[0].coordinate, titulo[:80]))
        else:
            raise SystemExit(f"No se reconoce la rosca en la hoja “{hoja.title}”")
        fila_hilos, cuerpo = cuerpo[0], cuerpo[1:]
        columnas = [i for i, c in enumerate(encabezado) if i and limpiar(c.value)]
        combinado = lambda c, que: revisar.append(
            (f"{que} combinado: un solo producto por precio, sin separar las medidas", hoja.title, c.coordinate, medida(c))
        )
        for i in columnas:
            if "-" in medida(encabezado[i]):
                combinado(encabezado[i], "Diámetro")
            elif "-" in hilos(fila_hilos[i]):
                dato = f"{medida(encabezado[i])}, {limpiar(fila_hilos[i].value)}"
                revisar.append(("Hilos combinados: al pedir hay que aclarar cuál", hoja.title, fila_hilos[i].coordinate, dato))
        for fila in cuerpo:
            largo = medida(fila[0])
            if "-" in largo:
                combinado(fila[0], "Largo")
            for i in columnas:
                if not limpiar(fila[i].value):
                    continue
                if not largo:
                    raise SystemExit(f"Precio sin largo en {hoja.title}!{fila[i].coordinate}")
                diametro, paso = medida(encabezado[i]), hilos(fila_hilos[i])
                texto = f'{diametro}" {paso}H x {largo}"' if pulgadas else f"M{diametro} paso {paso} x {largo} mm"
                agregar(
                    fila[i],
                    f"{letra}{letra_rosca}-{en_codigo(diametro)}-{en_codigo(paso)}-{en_codigo(largo)}",
                    f"{nombre}{texto_rosca} {texto}",
                )
        usadas |= {encabezado[i].coordinate for i in columnas} | {f[0].coordinate for f in cuerpo}

    # Control: ningún número de la hoja puede quedar sin leer
    primeras = {"L": 4, "A": 3}.get(letra, 0)
    for fila in filas:
        for i, celda in enumerate(fila):
            if isinstance(celda.value, (int, float)) and celda.coordinate not in usadas and i >= primeras:
                revisar.append(("Número suelto, fuera de la tabla: no se importa", hoja.title, celda.coordinate, celda.value))
    return productos


def revisar_precios(productos, revisar):
    """Precios que bajan al aumentar el largo y columnas con los mismos precios que otra"""
    columnas = {}
    for p in productos:
        if p["codigo"][7] in "CSFB":
            columnas.setdefault((p["hoja"], re.match("[A-Z]+", p["celda"])[0]), []).append(p)
    for (hoja, _), lista in columnas.items():
        for corto, largo in zip(lista, lista[1:]):
            if largo["precio"] < corto["precio"]:
                revisar.append(
                    ("Más barato que el largo anterior de su columna", hoja, largo["celda"], f"{corto['precio']} → {largo['precio']}")
                )
    claves = list(columnas)
    for i, a in enumerate(claves):
        for b in claves[i + 1 :]:
            precios = [[p["precio"] for p in columnas[c]][-5:] for c in (a, b)]
            if a[0] == b[0] and precios[0] == precios[1]:
                revisar.append((f"Los mismos precios que la columna {a[1]}", b[0], columnas[b][0]["celda"], "toda la columna"))


def hoja_con(libro, titulo, encabezados, filas, anchos):
    hoja = libro.create_sheet(titulo)
    hoja.append(encabezados)
    for fila in filas:
        hoja.append(fila)
    for i, (encabezado, ancho) in enumerate(zip(encabezados, anchos), 1):
        hoja.cell(1, i).font = Font(bold=True)
        hoja.column_dimensions[get_column_letter(i)].width = ancho
        formato = "@" if encabezado == "Código" else "#,##0.00" if "recio" in encabezado else None
        if formato:
            for (celda,) in hoja.iter_rows(min_row=2, min_col=i, max_col=i):
                celda.number_format = formato
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions


def libro_vacio():
    libro = openpyxl.Workbook()
    libro.remove(libro.active)
    return libro


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista de precios de ARLIMETAL")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    dibujados = textos_dibujados(args.lista)
    productos, revisar, tablas = [], [], 0
    for hoja in openpyxl.load_workbook(args.lista, data_only=True):
        if any(limpiar(c.value) for f in hoja.iter_rows() for c in f):
            productos += leer_hoja(hoja, dibujados[hoja.title], revisar)
            tablas += 1
    revisar_precios(productos, revisar)
    for campo in ("codigo", "descripcion"):
        repetidos = [v for v, n in Counter(p[campo] for p in productos).items() if n > 1]
        if repetidos:
            raise SystemExit(f"Hay productos con igual {campo}: {repetidos[:5]}")
    largos = [p["codigo"] for p in productos if len(p["codigo"]) > 30]
    if largos:
        raise SystemExit(f"El importador admite códigos de hasta 30 caracteres: {largos[:5]}")

    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro = libro_vacio()
    hoja_con(
        libro,
        "ARLIMETAL",
        ["Código", "Descripción", "Precio de lista"],
        [(p["codigo"], p["descripcion"], p["precio"]) for p in productos],
        [32, 95, 18],
    )
    libro.save(salida / "ARLIMETAL_normalizado.xlsx")

    control = libro_vacio()
    hoja_con(control, "Revisar", ["Motivo", "Hoja", "Celda", "Dato"], revisar, [75, 24, 9, 45])
    hoja_con(
        control,
        "Detalle",
        ["Código", "Descripción", "Precio por 100", "Hoja", "Celda", "Aplicación"],
        [(p["codigo"], p["descripcion"], p["precio"], p["hoja"], p["celda"], p["detalle"]) for p in productos],
        [32, 95, 16, 24, 9, 80],
    )
    control.save(salida / "ARLIMETAL_control.xlsx")

    vigencias = {m[1] for t in dibujados.values() if (m := re.search(r"Vigencia: (\w+ \d{4})", t))}
    print(f"Vigencia: {', '.join(sorted(vigencias)) or 'no indicada'}")
    print(f"{tablas} tablas → {len(productos)} productos")
    for hoja, cantidad in Counter(p["hoja"] for p in productos).items():
        print(f"  {hoja}: {cantidad}")
    print(f"Para revisar: {len(revisar)} (hoja “Revisar” del control)")


if __name__ == "__main__":
    main()
