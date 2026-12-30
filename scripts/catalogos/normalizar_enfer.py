"""
Normaliza la lista de precios de ENFER S.A. para el importador de "Pedidos a proveedores".

    pip install openpyxl
    python normalizar_enfer.py LISTA.xlsx --salida CARPETA

Genera ENFER_normalizado.xlsx: Código | Descripción (empaque) | Precio de lista. El precio es el de la fecha más nueva de
la lista, sin IVA ni bonificación. Del empaque se omite la cantidad si la descripción ya la indica: "... (50)" con
"BOLSA x 50u." queda "... (50) (BOLSA)", y "... (1)" con "UNIDAD" queda igual.
Las inconsistencias se muestran al terminar.
"""
import argparse
import re
from datetime import datetime
from pathlib import Path

import openpyxl
from openpyxl.styles import Font

UNIDAD = re.compile(r"^(1|P?UNI?D?I?AD(ES)?|UN IDAD|UNITARIO|BOLSITA X UNID|CAJA X UNIDAD|BLISTER-UNIDAD)$")
EMPAQUE = re.compile(r"^(?:1 )?(?P<envase>[A-Z][A-Z .]*?)\.?\s*(?:X|DE|C/)?\s*(?P<cantidad>\d+(?:[.,]\d+)?)\s*(?P<medida>[A-Z]*)\W*$", re.I)
MEDIDAS = {  # medida del empaque → cómo puede figurar en la descripción
    "u": r"(?:u|un|uni|unid|pz|pza|pzas)",
    "k": r"(?:kg|k)",
    "g": r"(?:g|gr|grs)",
    "m": r"(?:m|mt|mts)",
}
ENVASES = r"(?:bolsa|bolsita|b|caja|cajita|tira|set|pack|paq|bl|blister|rollo)\.?"


def limpiar(valor):
    return re.sub(r"\s+", " ", str(valor if valor is not None else "")).strip()


def resumir(empaque, descripcion):
    """Lo que el empaque suma a la descripción; vacío si nada"""
    empaque = re.sub(r"[\s.\-]+$", "", empaque)
    if UNIDAD.match(empaque.upper()):
        if re.search(r"[(I]\s*1\s*\)?$", descripcion):
            return ""
        return empaque if "BLISTER" in empaque.upper() else "UNIDAD"
    partes = EMPAQUE.match(empaque)
    if not partes:
        repetido = empaque.isdigit() and re.search(rf"\(\s*{empaque}\s*\)?$", descripcion)
        return "" if repetido else empaque
    envase, cantidad = partes["envase"].strip(), re.escape(partes["cantidad"]).replace(",", "[.,]").replace(r"\.", "[.,]")
    medida = partes["medida"].lower()
    tipo = "u" if medida in ("", "u", "un", "unid") else medida[0] if medida[0] in "kgm" else ""
    en_detalle = tipo and re.search(rf"(?<![\d.,/]){cantidad}\s*{MEDIDAS[tipo]}(?![a-z])", descripcion, re.I)
    al_final = tipo == "u" and re.search(rf"\(\s*{cantidad}\s*\)?$|\b{ENVASES}\s*x\s*{cantidad}(?!\d)", descripcion, re.I)
    if not en_detalle and not al_final:
        return re.sub(r"^1 (?=[A-Z])", "", empaque, flags=re.I)
    envase = re.sub(r"\s*\b(X|DE)$", "", envase, flags=re.I)
    return "" if re.search(rf"{re.escape(envase)}\s*x?\s*{cantidad}", descripcion, re.I) else envase


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista de precios de ENFER S.A.")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    filas = openpyxl.load_workbook(args.lista, data_only=True).worksheets[0].iter_rows(values_only=True)
    encabezado = next((f for f in filas if limpiar(f[0]) == "Cód. Artículo"), None)
    if not encabezado:
        raise SystemExit("No se encontró la fila de títulos")
    titulos = [limpiar(t) for t in encabezado]
    i_descripcion, i_empaque = titulos.index("Detalle Artículo"), titulos.index("Detalle Empaque")
    fecha, i_precio = max((t, i) for i, t in enumerate(encabezado) if isinstance(t, datetime))

    productos, avisos = {}, []
    for fila in filas:
        codigo, descripcion, precio = limpiar(fila[0]), limpiar(fila[i_descripcion]), fila[i_precio]
        if not codigo and not descripcion:
            continue
        if not codigo or not descripcion or codigo in productos:
            avisos.append(f"Sin código o descripción, o código repetido: no se importa. {codigo} {descripcion} {precio}")
            continue
        numero = isinstance(precio, (int, float)) and precio > 0
        if not numero or precio < 0.05:
            avisos.append(f"{'Precio simbólico' if numero else 'Sin precio'}: {codigo} {descripcion} {precio}")
        empaque = resumir(limpiar(fila[i_empaque]), descripcion)
        productos[codigo] = (codigo, f"{descripcion} ({empaque})" if empaque else descripcion, round(precio, 2) if numero else None)

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "ENFER"
    hoja.append(["Código", "Descripción", "Precio de lista"])
    for producto in productos.values():
        hoja.append(producto)
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (20, 95, 18)):
        hoja.column_dimensions[columna].width = ancho
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "ENFER_normalizado.xlsx")

    print(f"{len(productos)} productos, precios del {fecha:%d/%m/%Y}")
    print("\n".join(avisos))


if __name__ == "__main__":
    main()
