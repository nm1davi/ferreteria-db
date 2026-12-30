"""
Normaliza la lista de precios de GIABA para el importador de "Pedidos a proveedores".

    pip install openpyxl xlrd
    python normalizar_giaba.py LISTA.xls --salida CARPETA

Genera GIABA_normalizado.xlsx: Código | Descripción | Precio de lista. El precio es el original, a dos decimales. Corrige
los caracteres mal codificados ("albaÃ±il", "&quot;"). Los rubros no tienen unidad ni precio: se omiten,
igual que los conceptos administrativos (cheques, fletes, bonificaciones). El importador no acepta códigos con espacios
si no tienen números: "HH-II HEMBRA" pasa a "HH-II-HEMBRA".
Las inconsistencias se muestran al terminar.
"""
import argparse
import html
import re
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import openpyxl
import xlrd
from openpyxl.styles import Font

ADMINISTRATIVOS = re.compile(
    r"^(bonificación \d+%|catalogo y papeleria|cheque (rechazado|vencido)|descuento especial|gastos cheque rechazado"
    r"|servicio de flete|comprobante factura.*)$", re.I
)


def limpiar(valor):
    if isinstance(valor, float) and valor.is_integer():
        valor = int(valor)
    # Cada acento quedó como dos caracteres: sus bytes en UTF-8 leídos como Latin-1
    texto = re.sub(r"[\xc2\xc3][\x80-\xbf]", lambda par: par[0].encode("latin-1").decode("utf-8"), str(valor))
    return re.sub(r"\s+", " ", html.unescape(texto)).strip()


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista de precios de GIABA")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    hoja = xlrd.open_workbook(args.lista).sheet_by_index(0)
    if [limpiar(v) for v in hoja.row_values(0)[:4]] != ["Codigo", "Articulo", "Precio", "Unidad"]:
        raise SystemExit(f"Las columnas cambiaron: {hoja.row_values(0)}")
    productos, avisos = {}, []
    for n in range(1, hoja.nrows):
        codigo, descripcion, precio, unidad = hoja.row_values(n)[:4]
        codigo, descripcion = limpiar(codigo), limpiar(descripcion)
        if not limpiar(unidad) and precio == "":
            continue
        if ADMINISTRATIVOS.match(descripcion):
            avisos.append(f"No es un producto, no se importa: {codigo} {descripcion} {precio}")
            continue
        if " " in codigo and not re.search(r"\d", codigo):
            avisos.append(f"Código adaptado al importador: {codigo} → {codigo.replace(' ', '-')}")
            codigo = codigo.replace(" ", "-")
        numero = isinstance(precio, float) and precio > 0
        pesos = float(Decimal(repr(precio)).quantize(Decimal("0.01"), ROUND_HALF_UP)) if numero else None
        producto = (codigo, descripcion, pesos)
        if not codigo or not descripcion:
            avisos.append(f"Fila {n + 1}: sin código o descripción, no se importa. {producto}")
        elif codigo in productos:
            iguales = productos[codigo] == producto
            avisos.append(f"Fila {n + 1}: código repetido, {'mismos datos' if iguales else 'OTROS DATOS, queda el primero'}. {productos[codigo]} / {producto}")
        else:
            productos[codigo] = producto
            if (pesos or 0) < 1:
                avisos.append(f"{'Precio simbólico' if pesos else 'Sin precio'}: {producto}")

    libro = openpyxl.Workbook()
    salida_hoja = libro.active
    salida_hoja.title = "GIABA"
    salida_hoja.append(["Código", "Descripción", "Precio de lista"])
    for producto in productos.values():
        salida_hoja.append(producto)
    for celda in salida_hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in salida_hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (16, 80, 18)):
        salida_hoja.column_dimensions[columna].width = ancho
    salida_hoja.freeze_panes = "A2"
    salida_hoja.auto_filter.ref = salida_hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "GIABA_normalizado.xlsx")
    print(f"{len(productos)} productos")
    print("\n".join(avisos))


if __name__ == "__main__":
    main()
