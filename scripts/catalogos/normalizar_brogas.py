"""
Normaliza la lista de precios de BROGÁS para el importador de "Pedidos a proveedores".

    pip install openpyxl
    python normalizar_brogas.py LISTA.xlsx --salida CARPETA

Genera dos archivos:
  BROGAS_normalizado.xlsx  Código | Descripción | Precio de lista. Es el que se importa.
  BROGAS_control.xlsx      Datos para revisar. No se importa.

Los códigos son los originales, como texto. El precio es el de la columna "PRECIO DE LISTA", redondeado a centavos:
sin IVA ni descuentos, y sin multiplicarlo ni dividirlo por las unidades del bulto.
Las unidades por bulto se agregan al final de la descripción, "(5 un x bulto)", salvo que ya indique esa misma
cantidad como presentación: "(PACK X 6 U)", "(CAJA X10 U)", "BLISTER X10 UNIDADES".
"""
import argparse
import re
from collections import defaultdict
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import openpyxl
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter

PRESENTACION = re.compile(r"\b(?:pack|caja|blister|bulto|bolsa)\s*x\s*(\d+)\s*u", re.I)

# Contradicciones entre código y descripción. Se avisan mientras la lista siga diciendo lo mismo.
NOTAS = {
    "LLA-FIJC16": ("DE 17MM", "El código termina en 16 y la descripción dice 17 mm: parece cruzado con LLA-FIJC17"),
    "LLA-FIJC17": ("DE 16MM", "El código termina en 17 y la descripción dice 16 mm: parece cruzado con LLA-FIJC16"),
}


def limpiar(valor):
    return re.sub(r"\s+", " ", str(valor if valor is not None else "")).strip()


def leer_lista(ruta):
    hoja = openpyxl.load_workbook(ruta, data_only=True).worksheets[0]
    filas = hoja.iter_rows()
    for encabezado in filas:
        titulos = [limpiar(c.value).upper() for c in encabezado]
        if "CÓDIGO" in titulos and "DESCRIPCIÓN" in titulos:
            break
    else:
        raise SystemExit("No se encontró la fila de títulos")
    try:
        columnas = [titulos.index(t) for t in ("CÓDIGO", "DESCRIPCIÓN", "PRECIO DE LISTA", "UNID. X BULTO")]
    except ValueError as error:
        raise SystemExit(f"Falta una columna: {error}")

    renglones = []
    for fila in filas:
        codigo, descripcion, precio, bulto = (fila[i] for i in columnas)
        if not any(limpiar(c.value) for c in (codigo, descripcion, precio, bulto)):
            continue
        texto = limpiar(codigo.value)
        if isinstance(codigo.value, (int, float)):  # un código numérico puede mostrar ceros que no están guardados
            texto = re.sub(r"\.0$", "", texto)
            if re.fullmatch("0{2,}", codigo.number_format):
                texto = texto.zfill(len(codigo.number_format))
        numero = isinstance(precio.value, (int, float)) and precio.value > 0
        unidades = re.sub(r"\.0$", "", limpiar(bulto.value))
        renglones.append(
            {
                "fila": codigo.row,
                "codigo": texto,
                "descripcion": limpiar(descripcion.value),
                "precio": float(Decimal(repr(precio.value)).quantize(Decimal("0.01"), ROUND_HALF_UP)) if numero else None,
                "precio_original": precio.value,
                "bulto": int(unidades) if re.fullmatch(r"[1-9]\d*", unidades) else None,
                "bulto_original": bulto.value,
            }
        )
    return renglones


def procesar(renglones):
    productos, revisar, por_descripcion = {}, [], defaultdict(list)
    avisar = lambda r, motivo: revisar.append(
        (motivo, r["fila"], r["codigo"], r["descripcion"], r["precio_original"], r["bulto_original"])
    )
    for r in renglones:
        if not r["codigo"] or not r["descripcion"]:
            avisar(r, "Sin código: no se importa" if not r["codigo"] else "Sin descripción: no se importa")
            continue
        if r["codigo"] in productos:
            avisar(r, f"Código duplicado: queda el de la fila {productos[r['codigo']]['fila']}")
            continue
        productos[r["codigo"]] = r
        por_descripcion[r["descripcion"].upper()].append(r)
        if r["precio"] is None:
            avisar(r, "Sin precio")
        if r["bulto"] is None:
            avisar(r, "Sin unidades por bulto")
        texto, motivo = NOTAS.get(r["codigo"], ("", ""))
        if motivo and texto in r["descripcion"]:
            avisar(r, motivo)

        indicada = PRESENTACION.search(r["descripcion"])
        r["final"] = r["descripcion"]
        if indicada and int(indicada[1]) == r["bulto"]:
            avisar(r, "La descripción ya indica esa cantidad: no se agregó el bulto")
        elif r["bulto"]:
            r["final"] += f" ({r['bulto']} un x bulto)"
    for grupo in por_descripcion.values():
        for r in grupo if len(grupo) > 1 else []:
            avisar(r, f"Misma descripción que {', '.join(o['codigo'] for o in grupo if o is not r)}")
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


def libro_vacio():
    libro = openpyxl.Workbook()
    libro.remove(libro.active)
    return libro


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista de precios de BROGÁS")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    renglones = leer_lista(args.lista)
    productos, revisar = procesar(renglones)

    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro = libro_vacio()
    hoja_con(
        libro,
        "BROGAS",
        ["Código", "Descripción", "Precio de lista"],
        [(p["codigo"], p["final"], p["precio"]) for p in productos],
        [18, 110, 18],
    )
    libro.save(salida / "BROGAS_normalizado.xlsx")

    control = libro_vacio()
    hoja_con(
        control,
        "Revisar",
        ["Motivo", "Fila", "Código", "Descripción", "Precio de lista original", "Unid. x bulto"],
        sorted(revisar, key=lambda r: r[:2]),
        [80, 7, 18, 100, 24, 14],
    )
    control.save(salida / "BROGAS_control.xlsx")

    print(f"{len(renglones)} renglones → {len(productos)} productos")
    print(f"  Sin precio: {sum(p['precio'] is None for p in productos)}")
    print(f"  Sin unidades por bulto: {sum(p['bulto'] is None for p in productos)}")
    print(f"  Bulto agregado a la descripción: {sum(p['final'] != p['descripcion'] for p in productos)}")
    for motivo, fila, codigo, descripcion, *_ in sorted(revisar, key=lambda r: r[:2]):
        print(f"  Fila {fila}, {codigo}: {motivo}. {descripcion}")


if __name__ == "__main__":
    main()
