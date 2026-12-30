"""
Unifica las hojas de la lista de DOMINGUEZ (.xls) para el importador de "Pedidos a proveedores".

    pip install openpyxl xlrd
    python normalizar_dominguez.py LISTA.xls --salida CARPETA

Genera DOMINGUEZ_normalizado.xlsx: Código | Descripción | Precio de lista. El precio es el del proveedor, sin descuentos;
en la hoja IMPORTADO es la columna COSTO, no la que suma la ganancia. Los productos sin código llevan uno interno,
DH-DOM-00000, que se calcula con la descripción: el mismo producto recibe siempre el mismo. Un código repetido con
otro precio no se importa. Las inconsistencias se muestran al terminar.
"""
import argparse
import re
import zlib
from collections import defaultdict
from pathlib import Path

import openpyxl
import xlrd
from openpyxl.styles import Font

# Hoja → columnas de código, descripción y precio
HOJAS = {
    "IMPORTADO": (1, 2, 3),
    "LIJAS Y TINTAS": (1, 2, 3),
    "GUANTES": (0, 1, 2),
    "AEROSOL PINTURIC.": (0, 1, 2),
    "ELECTRICIDAD": (0, 1, 3),
    "TORNILLOS FIX": (0, 1, 2),
    "LIMPIEZA": (0, 1, 3),
    "DISCO FLAP": (0, 1, 2),
    "OFERTA HASTA AGOTAR STOK": (None, 0, 1),
    "OFERTA": (0, 1, 2),
    "DISCO DIAMANTADO": (0, 1, 2),
    "DIFUSORES": (None, 0, 2),
}
CONDICIONES = re.compile(r"CONTADO|DESCUENTO|NETO|CEL-|@|LISTA |DOMINGUEZ|^CODIGO|MIENTRAS|APROVECHA|OFRECE|EXELENTE", re.I)


def limpiar(valor):
    if isinstance(valor, float) and valor.is_integer():
        valor = int(valor)
    return re.sub(r"\s+", " ", str(valor)).strip()


def completar(hoja, seccion, descripcion, sin_codigo):
    """Suma el tipo de producto, la marca o la presentación que figuran en el título de la sección"""
    if hoja == "LIJAS Y TINTAS":
        if "TINTAS" in seccion:
            return f"TINTA PARA MADERA {descripcion}"
        return re.sub(r"^LIJA ", "LIJA HUNTER ", descripcion)
    if hoja == "AEROSOL PINTURIC.":
        return f"{'ESMALTE SINTETICO AEROSOL GRANDE' if 'GRANDE' in seccion else 'AEROSOL'} PINTURIC {descripcion}"
    if hoja == "TORNILLOS FIX" and "TROMPETA" in seccion:
        return f"{descripcion} (CABEZA TROMPETA PUNTA AGUJA)"
    if hoja == "DISCO FLAP" and "PERFUME" in seccion:
        return re.sub(r"^LAMPARA ", "LAMPARA PERFUME ", descripcion)
    if hoja == "DISCO DIAMANTADO":
        return re.sub(r"^DISCO ", "DISCO DIAMANTADO ", descripcion)
    if hoja == "OFERTA HASTA AGOTAR STOK":
        return f"{descripcion} (OFERTA)"
    if hoja == "OFERTA" and sin_codigo:  # colores bajo la foto del aerosol Pinturic
        return f"{'' if descripcion.startswith('CORTINA') else 'AEROSOL PINTURIC '}{descripcion} (OFERTA)"
    return descripcion


def leer(ruta):
    renglones = []
    for hoja in xlrd.open_workbook(ruta).sheets():
        nombre = hoja.name.strip()
        if nombre not in HOJAS:
            if any(limpiar(v) for f in range(hoja.nrows) for v in hoja.row_values(f)):
                raise SystemExit(f"Hoja nueva, sin configurar: “{nombre}”")
            continue
        i_codigo, i_descripcion, i_precio = HOJAS[nombre]
        seccion = ""
        for n in range(hoja.nrows):
            fila = hoja.row_values(n)
            codigo = re.sub(r"\s*\*+$", "", limpiar(fila[i_codigo])) if i_codigo is not None else ""
            descripcion, precio = limpiar(fila[i_descripcion]), fila[i_precio]
            numero = isinstance(precio, float) and precio > 0
            if not descripcion or isinstance(fila[i_descripcion], float):
                if codigo and not re.search(r"\d", codigo):
                    seccion = codigo.upper()
                continue
            tiene_codigo = re.search(r"\d", codigo) and len(codigo) < 12
            if not numero and not tiene_codigo:
                anterior = renglones[-1] if renglones else None
                if anterior and anterior["pos"] == (nombre, n) and anterior["descripcion"].endswith("CON CARGADOR Y (OFERTA)"):
                    anterior["descripcion"] = anterior["descripcion"].replace("(OFERTA)", f"{descripcion} (OFERTA)")
                elif not CONDICIONES.search(descripcion):
                    seccion = descripcion.upper()
                continue
            if nombre == "DIFUSORES":  # precio por cantidad: se toma el de 1 a 5 unidades
                if not descripcion.startswith("1 A "):
                    continue
                descripcion = seccion
            descripcion = re.sub(r"\s*\$ ?[\d.,]+$", "", descripcion)  # "CINTA DOBLE FAZ 18mm. $ 1700,00": precio viejo
            renglones.append(
                {
                    "codigo": codigo if tiene_codigo else "",
                    "descripcion": completar(nombre, seccion, descripcion, not tiene_codigo),
                    "precio": round(precio, 2) if numero else None,
                    "pos": (nombre, n + 1),
                }
            )
    return renglones


def main():
    opciones = argparse.ArgumentParser(description="Unifica la lista de precios de DOMINGUEZ")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    renglones = leer(args.lista)
    grupos = defaultdict(list)
    for r in renglones:
        r["interno"] = not r["codigo"]
        if r["interno"]:
            esencial = re.sub(r"[^A-Z0-9/]+", " ", r["descripcion"].upper()).strip()
            r["codigo"] = f"DH-DOM-{zlib.crc32(esencial.encode()) % 100000:05d}"
        grupos[re.sub(r"\s", "", r["codigo"].upper())].append(r)

    productos, avisos = [], []
    for grupo in grupos.values():
        elegido = max(grupo, key=lambda r: len(r["descripcion"]))  # la más completa
        basicas = {re.sub(r"[^A-Z0-9]|PERFUME", "", r["descripcion"].upper()) for r in grupo}
        if len({r["precio"] for r in grupo}) > 1 or len(basicas) > 1:
            avisos.append("REPETIDO CON OTROS DATOS, no se importa: " + " / ".join(f"{r['codigo']} {r['descripcion']} {r['precio']} {r['pos']}" for r in grupo))
            continue
        productos.append(elegido)
        if elegido["precio"] is None:
            avisos.append(f"Sin precio: {elegido['codigo']} {elegido['descripcion']}")

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "DOMINGUEZ"
    hoja.append(["Código", "Descripción", "Precio de lista"])
    for p in productos:
        hoja.append([p["codigo"], p["descripcion"], p["precio"]])
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (16, 80, 18)):
        hoja.column_dimensions[columna].width = ancho
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "DOMINGUEZ_normalizado.xlsx")

    print(f"{len(renglones)} renglones → {len(productos)} productos, {sum(p['interno'] for p in productos)} con código interno")
    print("\n".join(avisos))


if __name__ == "__main__":
    main()
