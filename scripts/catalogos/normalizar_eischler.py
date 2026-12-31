"""
Normaliza y junta las seis listas del proveedor EISCHLER (Eichler S.A.) para el importador de "Pedidos a proveedores".

    pip install openpyxl xlrd pymupdf
    python normalizar_eischler.py --mota MOTA.xlsx --3m 3M.xls --makita MAKITA.xlsx --penetrit PENETRIT.pdf \\
        --sinpar SIN_PAR.pdf --fischer FISCHER.pdf --salida CARPETA

Los precios se copian sin IVA ni descuentos; en cero, "-", "#N/A" o en blanco quedan sin precio.
  MOTA      código "Eichler / Mota"; hoja "excel" (la completa) más lo que sólo esté en "Lista".
  3M        tipo de producto (título de la sección), descripción, medida y grano; columna Precio s/IVA.
  MAKITA    Producto, Descripción Producto y Precio.
  PENETRIT  primera columna Código; la lista sólo trae el envase, sin el nombre del producto.
  SIN-PAR   título de la sección, medida y dientes; el precio grande vale para todo el grupo.
  FISCHER   columna gris (Precio de lista unitario; en las cintas perforadas es por metro).
Si un código se repite entre listas se le agrega la marca al final.
"""
import argparse
import re
import unicodedata
import warnings
from collections import Counter, OrderedDict
from pathlib import Path

import openpyxl
import pymupdf
import xlrd
from openpyxl.styles import Font

IMPORTE = re.compile(r"\$? ?(\d[\d.]*(?:,\d\d)?)")


def limpio(v):
    if isinstance(v, float) and v == int(v):
        v = int(v)
    return " ".join(str(v).split()) if v not in (None, "") else ""


def numero(v):
    """Precio como número; None si está vacío, en cero o no es un importe"""
    if isinstance(v, str):
        m = IMPORTE.fullmatch(v.strip())
        v = float(m[1].replace(".", "").replace(",", ".")) if m else None
    return round(v, 2) if v and v > 0 else None


def palabra_clave(t):
    return set(re.findall(r"[a-z0-9]+", unicodedata.normalize("NFD", t.lower()).encode("ascii", "ignore").decode()))


# ---------------------------------------------------------------- MOTA
def leer_mota(ruta):
    libro, salida, vistos = openpyxl.load_workbook(ruta, data_only=True), [], set()
    for nombre in ("excel", "Lista"):
        for fila in libro[nombre].iter_rows(values_only=True):
            eichler, mota, descripcion = (limpio(v) for v in fila[:3])
            if not eichler or not mota or eichler.lower() in ("codigo", "eichler") or eichler in vistos or "DESCONTINUADO" in descripcion:
                continue
            vistos.add(eichler)
            codigo = f"{eichler} / {mota}"
            if len(codigo) > 30 or len(codigo.split()) > 3:  # el importador no lo acepta: sólo el de Eichler, que ya incluye el de Mota
                codigo = eichler.replace(" ", "-")
            salida.append((codigo, descripcion.lstrip("'"), numero(fila[3])))
    return salida


# ---------------------------------------------------------------- 3M
TIPOS_3M = [  # título de la sección -> tipo de producto que se antepone ("" si la descripción ya lo dice)
    ("Lija al agua", "Lija al agua - Óxido de aluminio"), ("MASSA", 'Lija "MASSA"'), ("Tela Esmeril", "Tela Esmeril"),
    ("Paños", "Paño Scotch Brite"), ("Discos de corte", "Disco de corte"), ("Sellador", ""), ("Racionador", ""),
    ("Cinta de empaque", "Cinta de empaque"), ("Uso general envase", ""), ("Doble faz", "Cinta doble faz"),
    ("Antideslizante", "Cinta antideslizante Safety Walk"), ("Duct Tape", "Cinta Duct Tape"), ("demarcatoria", "Cinta demarcatoria"),
    ("Cintas Reflectivas", "Cinta reflectiva"), ("Electrica de goma", "Cinta aisladora de goma"), ("aisladoras Premium", "Cinta aisladora Premium"),
    ("Aisladoras Temflex", "Cinta aisladora"), ("respiratoria", "Protección respiratoria"), ("Ocular", "Protección ocular"),
    ("Auditiva", "Protección auditiva"), ("sujeta cuadros", "Command sujeta cuadros"), ("Command", "Gancho Command"),
    ("Bumpers", ""), ("Scotch transparente", ""), ("Demarcacion Vehicular", ""),
]


def leer_3m(ruta):
    hoja, salida, tipo = xlrd.open_workbook(ruta).sheet_by_index(0), [], ""
    for i in range(hoja.nrows):
        fila = hoja.row_values(i)[1:]
        codigo = limpio(fila[0])
        if codigo and fila[1] == "":
            tipo = next((t for clave, t in TIPOS_3M if clave.lower() in codigo.lower()), tipo)
        if not re.fullmatch(r"\d{4,6}", codigo):
            continue
        medida, tension = limpio(fila[2]), limpio(fila[6])
        if re.match(r"Caja x|empaque", medida):
            medida = ""
        descripcion = limpio(fila[1])
        medidas = [set(re.findall(r"\d+(?:\.\d+)?", t.replace(",", "."))) for t in (medida, descripcion)]
        if not medida.startswith("#") and medidas[0] and medidas[0] <= medidas[1]:  # la descripción ya trae la medida
            medida = ""
        if palabra_clave(tipo) <= palabra_clave(descripcion):
            tipo_ = ""
        else:
            tipo_ = tipo
        partes = [p for p in (tipo_, descripcion, re.sub(r"^# ", "#", medida), tension) if p]
        salida.append((codigo, " - ".join(partes), numero(fila[8])))
    return salida


# ---------------------------------------------------------------- MAKITA
def leer_makita(ruta):
    filas = openpyxl.load_workbook(ruta, data_only=True).active.iter_rows(min_row=2, values_only=True)
    return [(limpio(f[1]), limpio(f[2]), numero(f[4])) for f in filas if limpio(f[1])]


# ---------------------------------------------------------------- PDF
def renglones(pagina, tolerancia=3):
    filas = []
    for w in sorted(pagina.get_text("words"), key=lambda w: (w[1] + w[3]) / 2):
        y = (w[1] + w[3]) / 2
        if filas and y - filas[-1][0] < tolerancia:
            filas[-1][1].append(w)
        else:
            filas.append([y, [w]])
    return [(y, " ".join(w[4] for w in sorted(f, key=lambda w: w[0]))) for y, f in filas]


def leer_penetrit(ruta):
    salida = []
    for pagina in pymupdf.open(ruta):
        for _, t in renglones(pagina):
            m = re.fullmatch(r"(\d{3}-\d{5}) \d+ (.+?) ([\d.]+,\d\d)", t)
            if m:
                salida.append((m[1], f"PENETRIT {m[2]}", numero(m[3])))
    return salida


def leer_sinpar(ruta):
    salida, titulo, grupo = [], "", []
    documento = pymupdf.open(ruta)

    def cerrar(precio):
        for codigo, medida in grupo:
            salida.append((codigo, f"{titulo} SIN-PAR {medida}", precio))
        grupo.clear()

    precio = None
    for _, t in renglones(documento[0], 2):
        m = re.search(r"\b(\d{1,3}(?:\.\d{3})*,\d\d)$", t)
        if m:
            precio = numero(m[1])
            t = t[:m.start()].rstrip(" $.")
        if re.fullmatch(r"\(al .+\)", t):
            titulo += " " + t
        if re.match(r"Hojas de Sierra |Mini hoja", t):
            cerrar(precio)
            precio, titulo = None, re.sub(r"^Hojas", "Hoja", limpio(t.replace('" Nuevo "', "")))
        p = re.match(r"((?:SMF?|HJ)\d{4})(?: (\d+) ?x ?(\d+) d.*)?$", t)
        q = re.search(r"(\d+)x(\d+) (?:dtes\. )?dientes", t)
        if p:
            grupo.append([p[1], f"{p[2]} mm x {p[3]} dientes" if p[2] else ""])
        elif q:  # la medida puede haber quedado en otro renglón que su código
            next(g for g in grupo if not g[1])[1] = f"{q[1]} mm x {q[2]} dientes"
    cerrar(precio)
    for _, t in renglones(documento[1]):
        m = re.match(r"(HS\d{5}) HOJAS AR\.MAQ\. (.+? mm) ?- ?(\d+) Dts\. \d+ ?(?:\$ ?)?([\d.,-]*)$", t)
        if m:
            salida.append((m[1], f"Hoja de Sierra para Serrucho Mecánico Acero Rápido SIN-PAR {m[2]} - {m[3]} dientes", numero(m[4])))
    return salida


# Productos de FISCHER con el mismo nombre en la misma página: el dato de la tabla que los distingue
ACLARACION = {"616522": "x 25 unid.", "616521": "x 10 unid.", "610637": "ancho 17 mm", "610632": "ancho 12 mm"}


def leer_fischer(ruta):
    salida = []
    for pagina in pymupdf.open(ruta):
        palabras = [(*w[:5], (w[0] + w[2]) / 2, (w[1] + w[3]) / 2) for w in pagina.get_text("words")]
        lineas = []
        for b in pagina.get_text("dict")["blocks"]:
            for l in b.get("lines", []):
                t = limpio("".join(s["text"] for s in l["spans"]))
                if t:
                    lineas.append((*l["bbox"], t, max(s["size"] for s in l["spans"])))
        anclas = [l for l in lineas if re.match(r"Tipo de envase|Información técnica", l[4])]

        def titulo_de(ancla):
            """Renglones pegados arriba de "Tipo de envase", con el mismo margen"""
            titulo, y = [], ancla[1]
            for l in sorted((l for l in lineas if l[3] <= ancla[1] + 3 and abs(l[0] - ancla[0]) < 9 and l[5] >= 6.5), key=lambda l: -l[1]):
                if y - l[3] >= 14:
                    break
                if l[4] not in ("ConcreteXpert", "F3"):
                    titulo.insert(0, l[4])
                y = l[1]
            return " ".join(titulo), y

        for cab in sorted((w for w in palabras if w[4] == "CÓDIGO"), key=lambda w: w[1]):
            nombre = min((w for w in palabras if w[4] == "NOMBRE" and abs(w[6] - cab[6]) < 8), key=lambda w: abs(w[0] - cab[0]))
            gris = min((w for w in palabras if w[4] == "Precio" and abs(w[6] - cab[6]) < 16), key=lambda w: w[0])
            por_metro = any(w[4] == "metro" and abs(w[6] - cab[6]) < 16 and abs(w[0] - gris[0]) < 30 for w in palabras)
            arriba = [a for a in anclas if cab[1] - 60 < a[1] < cab[1]]
            titulo = titulo_de(max(arriba, key=lambda a: a[1]))[0] if arriba else ""
            fin = min([titulo_de(a)[1] - 1 for a in anclas if a[1] > cab[1]] + [790])
            codigos = sorted((w for w in palabras if re.fullmatch(r"\d{4,7}", w[4]) and abs(w[5] - cab[5]) < 26 and cab[3] < w[1] < fin), key=lambda w: (round(w[6]), w[0]))
            if not codigos:
                continue
            filas = []
            for c in codigos:
                if filas and abs(filas[-1]["y"] - c[6]) < 3:  # "531561 / 45790": un producto con dos códigos
                    filas[-1]["codigo"] += " / " + c[4]
                else:
                    filas.append({"codigo": c[4], "y": c[6], "nombre": []})
            izquierda = min(c[0] for c in codigos)
            for w in sorted((w for w in palabras if nombre[0] - 8 < w[0] and w[5] < izquierda and cab[3] + 2 < w[1] and w[3] < fin + 3), key=lambda w: (round(w[6] / 3), w[0])):
                min(filas, key=lambda f: abs(f["y"] - w[6]))["nombre"].append(w[4])
            precios = [w for w in palabras if gris[0] - 6 < w[5] < gris[0] + 34 and cab[3] < w[1] < fin and re.fullmatch(r"\$?\d[\d.]*", w[4])]
            for f in filas:
                p = min(precios, key=lambda w: abs(w[6] - f["y"]), default=None)
                precio = numero(p[4]) if p and abs(p[6] - f["y"]) < 7 else None
                texto = " ".join(f["nombre"]).split(" *Incluye")[0].rstrip("*")
                if titulo and not palabra_clave(titulo) <= palabra_clave(texto):
                    texto = f"{titulo} - {texto}"
                if f["codigo"] in ACLARACION:
                    texto += " - " + ACLARACION[f["codigo"]]
                salida.append((f["codigo"], texto + (" (precio por metro)" if por_metro else ""), precio, pagina.number + 1))
    return salida


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    listas = [("mota", "MOTA", leer_mota), ("3m", "3M", leer_3m), ("makita", "MAKITA", leer_makita),
              ("penetrit", "PENETRIT", leer_penetrit), ("sinpar", "SIN-PAR", leer_sinpar), ("fischer", "FISCHER", leer_fischer)]
    for clave, _, _ in listas:
        ap.add_argument("--" + clave, required=True)
    ap.add_argument("--salida", default=".")
    args = vars(ap.parse_args())
    warnings.filterwarnings("ignore")

    datos = {marca: leer(args[clave]) for clave, marca, leer in listas}
    marcas = {}
    for marca, filas in datos.items():
        for f in filas:
            marcas.setdefault(f[0], set()).add(marca)
    productos = OrderedDict()
    for marca, filas in datos.items():
        for codigo, descripcion, precio, *resto in filas:
            clave = codigo if len(marcas[codigo]) == 1 else f"{codigo}-{marca}"
            previo = productos.get(clave)
            if previo:
                print("Repetido en", marca, "|", codigo, "|", previo[1:], "|", (descripcion, precio))
                if previo[2] != precio:
                    clave += "-ALT"
                elif len(previo[1]) <= len(descripcion):
                    continue
            productos[clave] = (clave, descripcion, precio)
    for codigo, m in marcas.items():
        if len(m) > 1:
            print("Mismo código en", sorted(m), codigo)

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "EISCHLER"
    hoja.append(["Código", "Descripción", "Precio de lista"])
    for f in productos.values():
        hoja.append(f)
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (28, 110, 18)):
        hoja.column_dimensions[columna].width = ancho
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    salida = Path(args["salida"])
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "EISCHLER_normalizado.xlsx")
    print({m: (len(f), "sin precio", sum(x[2] is None for x in f)) for m, f in datos.items()})
    print(len(productos), "productos;", sum(f[2] is None for f in productos.values()), "sin precio")


if __name__ == "__main__":
    main()
