"""
Normaliza la lista de precios de BREMEN para el importador de "Pedidos a proveedores".

    pip install openpyxl
    python normalizar_bremen.py LISTA.xlsx --salida CARPETA

Genera dos archivos:
  BREMEN_normalizado.xlsx  Código | Descripción | Precio de lista. Es el que se importa.
  BREMEN_control.xlsx      Renglones para revisar y precios por cantidad. No se importa.

Los códigos son los originales. El precio es el de la columna "Precio de Lista", redondeado a centavos: sin IVA,
descuentos ni márgenes, y sin multiplicarlo ni dividirlo por las unidades de la caja.
Las "Unidades x CAJA" se agregan al final de la descripción, salvo que ya diga cuánto trae la caja.
Un código repetido es el mismo producto con precio por cantidad: se importa el precio por unidad (Cantidad 1).
"""
import argparse
import re
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import openpyxl
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter


# "(Caja 5.000 uni)", "(Caja x 10unid)", "CAJA EXPENDEDORA (48 Pzs)"; no "Caja Metal" ni "[10 unid]", que es el pack
YA_DICE_CAJA = re.compile(r"\bcaja( expendedora)?\s*\(?\s*x?\s*[\d.]+\s*(un|pz)", re.I)


def limpiar(valor):
    return re.sub(r"\s+", " ", str(valor if valor is not None else "")).strip()


def leer_lista(ruta):
    hoja = openpyxl.load_workbook(ruta, data_only=True).worksheets[0]
    filas = hoja.iter_rows(values_only=True)
    for n_titulos, titulos in enumerate(filas, 1):
        titulos = [limpiar(t).upper() for t in titulos]
        if "CÓDIGO" in titulos and "PRODUCTO" in titulos:
            break
    else:
        raise SystemExit("No se encontró la fila de títulos")
    try:
        columnas = [titulos.index(t.upper()) for t in ("Código", "Producto", "Precio de Lista", "Unidades x CAJA", "Cantidad")]
    except ValueError as error:
        raise SystemExit(f"Falta una columna: {error}")
    renglones = []
    for fila, celdas in enumerate(filas, n_titulos + 1):
        codigo, descripcion, precio, caja, cantidad = (celdas[i] for i in columnas)
        # Al pie hay aclaraciones: tienen texto, pero ningún otro dato
        if not limpiar(codigo) and precio is None and caja is None and cantidad is None:
            continue
        numero = isinstance(precio, (int, float)) and precio > 0
        unidades = limpiar(caja)
        renglones.append(
            {
                "fila": fila,
                "codigo": limpiar(codigo),
                "descripcion": limpiar(descripcion),
                "precio": float(Decimal(repr(precio)).quantize(Decimal("0.01"), ROUND_HALF_UP)) if numero else None,
                "precio_original": precio,
                "caja": int(unidades) if re.fullmatch(r"[1-9]\d*", unidades) else None,
                "caja_original": caja,
                "cantidad": cantidad,
            }
        )
    return renglones


def procesar(renglones):
    productos, por_cantidad, revisar = {}, [], []
    avisar = lambda r, motivo: revisar.append(
        (motivo, r["fila"], r["codigo"], r["descripcion"], r["precio_original"], r["caja_original"])
    )
    for r in renglones:
        if not r["codigo"] or not r["descripcion"]:
            avisar(r, "Sin código: no se importa" if not r["codigo"] else "Sin descripción: no se importa")
            continue
        base = productos.get(r["codigo"])
        if not base:
            productos[r["codigo"]] = r
            if r["cantidad"] != 1:
                avisar(r, f"El precio es por {r['cantidad']} y no figura el precio por unidad")
            if r["precio"] is None:
                avisar(r, "Sin precio")
            if r["caja"] is None:
                avisar(r, "Sin unidades por caja")
        elif base["descripcion"].upper() == r["descripcion"].upper() and r["cantidad"] != base["cantidad"]:
            por_cantidad.append((r["codigo"], r["descripcion"], base["precio"], r["cantidad"], r["precio"], r["fila"]))
        else:
            avisar(r, f"Código repetido con otros datos: queda el de la fila {base['fila']}")

    productos = list(productos.values())
    for p in productos:
        p["final"] = p["descripcion"]
        if YA_DICE_CAJA.search(p["descripcion"]):
            avisar(p, "La descripción ya indica la caja: no se agregó la columna")
        elif p["caja"]:
            p["final"] += f" ({p['caja']} unid. por caja)"
    return productos, por_cantidad, revisar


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
    opciones = argparse.ArgumentParser(description="Normaliza la lista de precios de BREMEN")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    renglones = leer_lista(args.lista)
    productos, por_cantidad, revisar = procesar(renglones)

    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro = libro_vacio()
    hoja_con(
        libro,
        "BREMEN",
        ["Código", "Descripción", "Precio de lista"],
        [(p["codigo"], p["final"], p["precio"]) for p in productos],
        [16, 95, 18],
    )
    libro.save(salida / "BREMEN_normalizado.xlsx")

    control = libro_vacio()
    hoja_con(
        control,
        "Revisar",
        ["Motivo", "Fila", "Código", "Descripción", "Precio de Lista original", "Unidades x CAJA"],
        sorted(revisar, key=lambda r: r[:2]),
        [55, 7, 12, 90, 24, 17],
    )
    hoja_con(
        control,
        "Precios por cantidad",
        ["Código", "Descripción", "Precio de lista por unidad", "Desde cantidad", "Precio de lista por cantidad", "Fila"],
        por_cantidad,
        [12, 90, 25, 15, 27, 7],
    )
    control.save(salida / "BREMEN_control.xlsx")

    print(f"{len(renglones)} renglones → {len(productos)} productos")
    print(f"  Renglones de precio por cantidad: {len(por_cantidad)}, en {len({c for c, *_ in por_cantidad})} productos")
    print(f"  Sin precio: {sum(p['precio'] is None for p in productos)}")
    print(f"  Sin unidades por caja: {sum(p['caja'] is None for p in productos)}")
    print(f"Para revisar: {len(revisar)} (hoja “Revisar” del control)")


if __name__ == "__main__":
    main()
