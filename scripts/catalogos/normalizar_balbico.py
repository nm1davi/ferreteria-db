"""
Normaliza la lista de precios de BALBICO (.xls) para el importador de "Pedidos a proveedores".

    pip install openpyxl xlrd
    python normalizar_balbico.py LISTA.xls --salida CARPETA

Genera dos archivos:
  BALBICO_normalizado.xlsx  Código | Descripción | Precio de lista. Es el que se importa.
  BALBICO_control.xlsx      Artículos tachados (sin stock) y datos para revisar. No se importa.

Códigos y descripciones son los originales. El precio es el de la columna "Precio de lista", sin IVA, descuentos,
ofertas ni bonificaciones.
Los artículos tachados se importan igual, y figuran tachados en el archivo normalizado. En la lista el tachado es un
formato condicional que se activa cuando la columna K, sin título, es mayor que cero: se lee ese dato.
"""
import argparse
import re
from collections import defaultdict
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import openpyxl
import xlrd
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter

COLUMNA_TACHADO = 10  # K


def limpiar(valor):
    if isinstance(valor, float) and valor.is_integer():
        valor = int(valor)
    return re.sub(r"\s+", " ", str(valor)).strip()


def leer_lista(ruta):
    libro = xlrd.open_workbook(ruta, formatting_info=True)
    hoja = libro.sheet_by_index(0)
    for n_titulos in range(hoja.nrows):
        titulos = [limpiar(v).upper() for v in hoja.row_values(n_titulos)]
        if "CÓDIGO" in titulos:
            break
    else:
        raise SystemExit("No se encontró la fila de títulos")
    faltan = {"DESCRIPCIÓN", "PRECIO DE LISTA"} - set(titulos)
    if faltan:
        raise SystemExit(f"Faltan columnas: {', '.join(faltan)}")
    if titulos[COLUMNA_TACHADO]:
        raise SystemExit(f"La columna K ahora tiene título (“{titulos[COLUMNA_TACHADO]}”): hay que revisar cómo se marca el tachado")
    i_codigo, i_descripcion, i_precio = (titulos.index(t) for t in ("CÓDIGO", "DESCRIPCIÓN", "PRECIO DE LISTA"))

    renglones = []
    for n in range(n_titulos + 1, hoja.nrows):
        codigo, descripcion = limpiar(hoja.cell_value(n, i_codigo)), limpiar(hoja.cell_value(n, i_descripcion))
        precio, marca = hoja.cell_value(n, i_precio), hoja.cell_value(n, COLUMNA_TACHADO)
        if not re.search(r"\w", f"{codigo}{descripcion}{limpiar(precio)}"):  # vacía o la línea de puntos del final
            continue
        fuente = libro.font_list[libro.xf_list[hoja.cell_xf_index(n, i_descripcion)].font_index]
        numero = isinstance(precio, float) and precio > 0
        renglones.append(
            {
                "fila": n + 1,
                "codigo": codigo,
                "descripcion": descripcion,
                "precio": float(Decimal(repr(precio)).quantize(Decimal("0.01"), ROUND_HALF_UP)) if numero else None,
                "precio_original": precio,
                "tachado": bool(fuente.struck_out) or (isinstance(marca, float) and marca > 0),
            }
        )
    return renglones


def procesar(renglones):
    productos, revisar, por_descripcion = {}, [], defaultdict(list)
    for r in renglones:
        avisar = lambda motivo: revisar.append((motivo, r["fila"], r["codigo"], r["descripcion"], r["precio_original"]))
        if not r["codigo"]:
            avisar("Sin código: no se importa")
        elif not r["descripcion"]:
            avisar("Código sin descripción: no se importa")
        elif r["codigo"] in productos:
            avisar(f"Código duplicado: queda el de la fila {productos[r['codigo']]['fila']}")
        else:
            productos[r["codigo"]] = r
            por_descripcion[r["descripcion"].upper()].append(r)
            if r["precio"] is None:
                avisar("Sin precio")
            elif r["precio"] < 1:
                avisar("Precio simbólico")
    for grupo in por_descripcion.values():
        for r in grupo if len(grupo) > 1 else []:
            otros = ", ".join(o["codigo"] for o in grupo if o is not r)
            revisar.append((f"Misma descripción que el código {otros}", r["fila"], r["codigo"], r["descripcion"], r["precio_original"]))
    return list(productos.values()), revisar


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
    return hoja


def libro_vacio():
    libro = openpyxl.Workbook()
    libro.remove(libro.active)
    return libro


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista de precios de BALBICO")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    renglones = leer_lista(args.lista)
    productos, revisar = procesar(renglones)
    tachados = [p for p in productos if p["tachado"]]

    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro = libro_vacio()
    hoja = hoja_con(
        libro,
        "BALBICO",
        ["Código", "Descripción", "Precio de lista"],
        [(p["codigo"], p["descripcion"], p["precio"]) for p in productos],
        [16, 95, 18],
    )
    for n, p in enumerate(productos, 2):
        if p["tachado"]:
            for celda in hoja[n]:
                celda.font = Font(strike=True)
    libro.save(salida / "BALBICO_normalizado.xlsx")

    control = libro_vacio()
    hoja_con(
        control,
        "Sin stock (tachados)",
        ["Código", "Descripción", "Precio de lista", "Fila"],
        [(p["codigo"], p["descripcion"], p["precio"], p["fila"]) for p in tachados],
        [12, 95, 16, 7],
    )
    hoja_con(control, "Revisar", ["Motivo", "Fila", "Código", "Descripción", "Precio original"], revisar, [50, 7, 12, 95, 16])
    control.save(salida / "BALBICO_control.xlsx")

    print(f"{len(renglones)} renglones → {len(productos)} productos, {len(tachados)} tachados")
    print(f"  Sin precio: {sum(p['precio'] is None for p in productos)}")
    for motivo, fila, codigo, descripcion, precio in revisar:
        print(f"  Fila {fila}, {codigo}: {motivo}. {descripcion} {precio}")


if __name__ == "__main__":
    main()
