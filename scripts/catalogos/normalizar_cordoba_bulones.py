"""
Unifica las listas de CÓRDOBA BULONES (general, mechas, electrodos/escaleras/cintas) para el importador.

    pip install openpyxl
    python normalizar_cordoba_bulones.py LISTA1.xlsx LISTA2.xlsx ... --salida CARPETA

Genera CORDOBA_BULONES_normalizado.xlsx: Código | Descripción | Precio de lista. El precio es el de lista unitario,
sin IVA ni descuentos. Al final de la descripción va la presentación: unidades por caja fracción en la lista general
y por set en la de mechas, si la celda tiene valor. La de electrodos, escaleras y cintas no la lleva. Un código repetido con los mismos datos queda una vez. Si los datos difieren no se importa
ninguno: todos quedan en CORDOBA_BULONES_control.xlsx, que solo se genera en ese caso.
"""
import argparse
import re
from collections import defaultdict
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from fractions import Fraction
from pathlib import Path

import openpyxl
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter

COLUMNAS = ("CODIGO INTERNO", "PRODUCTO", "DESCRIPCION ADICIONAL", "PRECIO DE LISTA UNITARIO")

PRESENTACION = {"UNIDAD CAJA FRACCION": "unid. x caja fracción", "UNIDADES X SET": "unid. x set"}


def limpiar(valor):
    return re.sub(r"\s+", " ", str(valor if valor is not None else "")).strip()


def medida(celda):
    """El texto que muestra Excel: las fracciones están guardadas como decimales y algunas medidas, como fechas"""
    valor = celda.value
    if isinstance(valor, datetime):
        raise SystemExit(f"Medida guardada como fecha en {celda.parent.title}!{celda.coordinate} ({celda.number_format})")
    if isinstance(valor, float) and "?/?" in celda.number_format and not valor.is_integer():
        fraccion = Fraction(valor).limit_denominator(64)
        entero, resto = divmod(fraccion.numerator, fraccion.denominator)
        return f"{entero} {resto}/{fraccion.denominator}".removeprefix("0 ")
    if isinstance(valor, float):
        return f"{valor:g}".replace(".", ",")
    return limpiar(valor)


def leer(ruta):
    renglones = []
    for hoja in openpyxl.load_workbook(ruta, data_only=True):
        columnas = None
        for fila in hoja.iter_rows():
            if columnas is None:
                titulos = [limpiar(c.value).upper() for c in fila]
                if COLUMNAS[0] in titulos:
                    columnas = [titulos.index(t) for t in COLUMNAS]
                    i_presentacion = next((titulos.index(t) for t in PRESENTACION if t in titulos), None)
                    unidad = PRESENTACION[titulos[i_presentacion]] if i_presentacion is not None else ""
                continue
            codigo, producto, adicional, precio = (fila[i] for i in columnas)
            if not limpiar(codigo.value) and not limpiar(producto.value):
                continue
            unidades = limpiar(fila[i_presentacion].value) if unidad else ""
            sufijo = f"({unidades} {unidad})" if unidades not in ("", "0", "-") else ""
            numero = isinstance(precio.value, (int, float)) and precio.value > 0
            renglones.append(
                {
                    "codigo": limpiar(codigo.value),
                    "descripcion": limpiar(f"{limpiar(producto.value)} {medida(adicional)} {sufijo}"),
                    "precio": float(Decimal(repr(precio.value)).quantize(Decimal("0.01"), ROUND_HALF_UP)) if numero else None,
                    "precio_original": precio.value,
                    "origen": f"{Path(ruta).name} / {hoja.title} / fila {codigo.row}",
                }
            )
        if columnas is None and hoja.max_row > 1:
            raise SystemExit(f"No se encontraron los títulos en la hoja “{hoja.title}”")
    return renglones


def guardar(ruta, titulo, encabezados, filas, anchos):
    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = titulo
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
    libro.save(ruta)


def main():
    opciones = argparse.ArgumentParser(description="Unifica las listas de precios de CÓRDOBA BULONES")
    opciones.add_argument("listas", nargs="+")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    por_codigo, incompletos = defaultdict(list), []
    renglones = [r for ruta in args.listas for r in leer(ruta)]
    for r in renglones:
        if r["codigo"] and r["descripcion"]:
            por_codigo[r["codigo"].upper()].append(r)
        else:
            incompletos.append(r)
    datos = lambda r: (re.sub(r"\s", "", r["descripcion"].upper()), r["precio"])
    conflictos = [grupo for grupo in por_codigo.values() if len({datos(r) for r in grupo}) > 1]
    productos = [grupo[0] for grupo in por_codigo.values() if len({datos(r) for r in grupo}) == 1]

    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    guardar(
        salida / "CORDOBA_BULONES_normalizado.xlsx",
        "CORDOBA BULONES",
        ["Código", "Descripción", "Precio de lista"],
        [(p["codigo"], p["descripcion"], p["precio"]) for p in productos],
        [16, 95, 18],
    )
    control = salida / "CORDOBA_BULONES_control.xlsx"
    control.unlink(missing_ok=True)
    revisar = [("Código repetido con datos distintos: no se importa", r) for g in conflictos for r in g]
    revisar += [("Falta el código o la descripción: no se importa", r) for r in incompletos]
    if revisar:
        guardar(
            control,
            "Revisar",
            ["Motivo", "Código", "Descripción", "Precio de lista", "Origen"],
            [(m, r["codigo"], r["descripcion"], r["precio"], r["origen"]) for m, r in revisar],
            [50, 16, 90, 18, 80],
        )

    print(f"{len(renglones)} renglones → {len(productos)} productos, {sum(p['precio'] is None for p in productos)} sin precio")
    print(f"Repetidos iguales: {sum(len(g) - 1 for g in por_codigo.values() if len({datos(r) for r in g}) == 1)}")
    for motivo, r in revisar:
        print(f"{motivo}: {r['codigo']} | {r['descripcion']} | {r['precio_original']} | {r['origen'][-60:]}")


if __name__ == "__main__":
    main()
