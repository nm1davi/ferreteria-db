"""
Normaliza la lista de precios de COMASFER (COMAFER S.R.L.) para el importador de "Pedidos a proveedores".

    pip install openpyxl
    python normalizar_comasfer.py LISTA.xlsx --salida CARPETA

Genera dos archivos:
  COMASFER_normalizado.xlsx  Código | Descripción | Precio de lista. Es el que se importa.
  COMASFER_control.xlsx      Datos para revisar y cómo se combinó cada descripción. No se importa.

Los códigos son los originales, como texto. El precio es el de "PRECIO DE LISTA", redondeado a centavos, sin IVA
ni descuentos.
La descripción adicional se agrega entre paréntesis solo si dice algo nuevo: se omite cuando repite el código o algo
que ya está en la descripción, y se le quitan las medidas y referencias repetidas al principio o al final.
"""
import argparse
import re
import unicodedata
from collections import defaultdict
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import openpyxl
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter

# Adicionales cortados o sin sentido por sí solos. (código, texto original) → descripción final y por qué
AJUSTES = {
    ("580412", "jas"): ("JUEGO PEINES MEDIR ROSCA 52 Hojas", "La descripción estaba cortada (“52 Ho” + “jas”): se unió"),
    ("426281", "LAR DE HSS (R782)"): (
        "EJE C/TORNI.P/SIERRA CIRC R782 (CIRCULAR DE HSS)",
        "El adicional continúa la palabra cortada (“CIRC” + “LAR DE HSS”): se completó",
    ),
    ("426280", "CIRC. DE HSS 7"): (
        "MINI SIERRA CIRC.DE HSS (R487)",
        "El adicional repite la descripción, con la referencia cortada (“7” por R487): no se agregó",
    ),
    ("536746", "0mm"): ('BOCALLAVE ENC. 3/4" 46 mm', "El adicional dice “0mm”: no se agregó"),
}
# Contradicciones de la lista. Se avisan mientras el texto siga igual.
NOTAS = {
    ("350667", "12mm CAB.CONICA 90°"): "La descripción dice 15 mm y el adicional, 12 mm",
    ("390386", "SDS MAX LARGO 320mm"): "La descripción termina en 390385, que es el código del modelo corto",
}

MIXTA = r"(?<![\d/])\d+ \d+/\d+\"?"  # 1 1/4"
MEDIDA_INICIAL = re.compile(r"^\d+(?:[.,]\d+)?\s?mm\b\s*", re.I)
PIEZA_FINAL = re.compile(
    rf"[\s-]*(\(?\b[A-Z]\d{{3}}\)?|\b\d+(?:[.,]\d+)?\s?mm|{MIXTA}|(?<![\d/])\d+/\d+\"?|(?<![\d/])\d+\")$", re.I
)


def limpiar(valor):
    return re.sub(r"\s+", " ", str(valor if valor is not None else "")).strip()


def esencial(texto):
    texto = unicodedata.normalize("NFD", texto.upper())
    return re.sub(r"[^A-Z0-9]+", "", re.sub(r"[\u0300-\u036f]", "", texto))


def figura(pieza, descripcion):
    """Si la medida o referencia está completa en la descripción: 1/4" no figura en 11/4" ni en 1 1/4\" """
    pieza = re.sub(r"(?<=\d)(?:\\ )?mm$", r"\\s?mm", re.escape(pieza.strip("() ")), flags=re.I)
    return re.search(rf"(?<![\d/])(?<!\d[.,\s]){pieza}" + ("" if re.search(r"mm$|\"$", pieza, re.I) else r"(?!\d)"), descripcion, re.I)


def novedad(descripcion, adicional, codigo):
    """Lo que el adicional suma a la descripción; vacío si no suma nada"""
    partes = adicional.split(" / ")
    if len(partes) > 1 and codigo in partes:  # "550255 / 550209": su código y otro de referencia
        adicional = " / ".join(p for p in partes if p != codigo)

    def repetido(texto):
        if esencial(texto) in (esencial(codigo), ""):
            return True
        mixta = re.search(MIXTA, texto)  # si la descripción dice 11/4", 1 1/4" lo aclara
        return esencial(texto) in esencial(descripcion) and not (mixta and not figura(mixta[0], descripcion))

    if repetido(adicional):
        return ""
    inicial = MEDIDA_INICIAL.match(adicional)
    if inicial and inicial.end() < len(adicional) and figura(inicial[0].strip(), descripcion):
        adicional = adicional[inicial.end() :]
    final = PIEZA_FINAL.search(adicional)
    if final and final.start() > 0 and figura(final[1], descripcion):
        adicional = adicional[: final.start()].strip()
    if repetido(adicional) or repetido(re.sub(r"^P/", "", adicional)):
        return ""
    return re.sub(r"^\(([^()]*)\)$", r"\1", adicional)


def leer_lista(ruta):
    filas = openpyxl.load_workbook(ruta, data_only=True).worksheets[0].iter_rows(values_only=True)
    vigencia = ""
    for n_titulos, fila in enumerate(filas, 1):
        titulos = [limpiar(v).upper() for v in fila]
        vigencia = next((t for t in titulos if re.match(r"LISTA \d", t)), vigencia)
        if "CÓDIGO" in titulos and "DESCRIPCIÓN" in titulos:
            break
    else:
        raise SystemExit("No se encontró la fila de títulos")
    try:
        columnas = [titulos.index(t) for t in ("CÓDIGO", "DESCRIPCIÓN", "DESCRI. ADICIONAL", "PRECIO DE LISTA")]
    except ValueError as error:
        raise SystemExit(f"Falta una columna: {error}")

    renglones = []
    for n, fila in enumerate(filas, n_titulos + 1):
        codigo, descripcion, adicional, precio = (fila[i] for i in columnas)
        if not any(limpiar(v) for v in (codigo, descripcion, adicional, precio)):
            continue
        numero = isinstance(precio, (int, float)) and precio > 0
        renglones.append(
            {
                "fila": n,
                "codigo": limpiar(codigo),
                "descripcion": limpiar(descripcion),
                "adicional": limpiar(adicional),
                "precio": float(Decimal(repr(precio)).quantize(Decimal("0.01"), ROUND_HALF_UP)) if numero else None,
                "precio_original": precio,
            }
        )
    return vigencia, renglones


def procesar(renglones):
    revisar, por_codigo = [], defaultdict(list)
    avisar = lambda r, motivo: revisar.append(
        (motivo, r["fila"], r["codigo"], r["descripcion"], r["adicional"], r["precio_original"])
    )
    for r in renglones:
        if not r["codigo"] or not r["descripcion"]:
            avisar(r, "Sin código: no se importa" if not r["codigo"] else "Sin descripción: no se importa")
            continue
        por_codigo[r["codigo"]].append(r)
        clave = (r["codigo"], r["adicional"])
        if clave in AJUSTES:
            r["final"], motivo = AJUSTES[clave]
            avisar(r, motivo)
        else:
            nuevo = novedad(r["descripcion"], r["adicional"], r["codigo"]) if r["adicional"] else ""
            r["final"] = f"{r['descripcion']} ({nuevo})" if nuevo else r["descripcion"]
        if clave in NOTAS:
            avisar(r, NOTAS[clave])
        if r["precio"] is None:
            avisar(r, "Sin precio")

    productos = []
    for repetidos in por_codigo.values():
        elegido = max(repetidos, key=lambda r: r["precio"] or 0)  # con dos precios, el mayor: no subestima el costo
        productos.append(elegido)
        for r in repetidos if len(repetidos) > 1 else []:
            avisar(r, "Código duplicado: " + ("se importa este precio, el mayor" if r is elegido else "no se importa este renglón"))
    return sorted(productos, key=lambda r: r["fila"]), revisar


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
    opciones = argparse.ArgumentParser(description="Normaliza la lista de precios de COMASFER")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    vigencia, renglones = leer_lista(args.lista)
    productos, revisar = procesar(renglones)

    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro = libro_vacio()
    hoja_con(
        libro,
        "COMASFER",
        ["Código", "Descripción", "Precio de lista"],
        [(p["codigo"], p["final"], p["precio"]) for p in productos],
        [16, 80, 18],
    )
    libro.save(salida / "COMASFER_normalizado.xlsx")

    control = libro_vacio()
    hoja_con(
        control,
        "Revisar",
        ["Motivo", "Fila", "Código", "Descripción", "Adicional", "Precio de lista original"],
        sorted(revisar, key=lambda r: (r[2], r[1])),
        [80, 7, 12, 40, 28, 24],
    )
    con_adicional = [p for p in productos if p["adicional"]]
    hoja_con(
        control,
        "Descripciones combinadas",
        ["Código", "Descripción final", "Descripción original", "Adicional original", "Fila"],
        [(p["codigo"], p["final"], p["descripcion"], p["adicional"], p["fila"]) for p in con_adicional],
        [12, 65, 40, 28, 7],
    )
    control.save(salida / "COMASFER_control.xlsx")

    print(vigencia or "Lista sin fecha")
    print(f"{len(renglones)} renglones → {len(productos)} productos")
    print(f"  Sin precio: {sum(p['precio'] is None for p in productos)}")
    print(f"  Con adicional en la lista: {len(con_adicional)}, agregado: {sum(p['final'] != p['descripcion'] for p in con_adicional)}")
    for motivo, fila, codigo, descripcion, adicional, precio in revisar:
        print(f"  Fila {fila}, {codigo}: {motivo}. {descripcion} | {adicional} | {precio}")


if __name__ == "__main__":
    main()
