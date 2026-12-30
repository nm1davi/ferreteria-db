"""
Normaliza la lista de TUBULON para el importador de "Pedidos a proveedores".

    pip install openpyxl
    python normalizar_tubulon.py LISTA.xlsx --dolar 1655 --salida CARPETA

Pasa el Precio de lista de dólares a pesos. El color de cada fila indica el material: se agrega a la descripción
solo si no figura ninguno, y si la descripción nombra otro material se avisa y se deja como está.
"""
import argparse
import re
from collections import Counter
from pathlib import Path

import openpyxl
from openpyxl.styles import Font

# Colores del archivo: (número en la paleta del tema, o RGB) -> material
COLORES = {7: "BRONCE", 9: "HIERRO", 0: "ACERO TEMPLADO", 8: "AISI304", "FFFFC6B9": "AISI316"}
MATERIAL = re.compile(r"\b(BRONCE|HIERRO|ACERO TEMPLADO|ALUMINIO|AISI ?\d{3})\b", re.IGNORECASE)


def material_del_color(celda):
    color = celda.fill.fgColor if celda.fill.fill_type else None
    clave = color and (color.theme if color.type == "theme" else color.rgb)
    if clave not in COLORES:
        raise SystemExit(f"Color sin material conocido en {celda.coordinate}: {clave}")
    return COLORES[clave]


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista de TUBULON")
    opciones.add_argument("lista")
    opciones.add_argument("--dolar", type=float, required=True, help="pesos por dólar")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    filas = openpyxl.load_workbook(args.lista, data_only=True).worksheets[0].iter_rows(max_col=3)
    for fila in filas:
        if [str(c.value).strip() for c in fila] == ["CODIGO", "ARTICULO", "PRECIO DE LISTA"]:
            break
    else:
        raise SystemExit("No se encontró la fila CODIGO | ARTICULO | PRECIO DE LISTA")

    productos, repetidos, agregados, contradicciones = {}, [], Counter(), Counter()
    for codigo, articulo, precio in filas:
        if codigo.value is None:
            continue
        clave, descripcion = (" ".join(str(c.value or "").split()) for c in (codigo, articulo))
        esperado, escrito = material_del_color(codigo), MATERIAL.search(descripcion)
        if not escrito:
            # Como escribe Tubulon: el material antes de la medida, que va entre paréntesis al final
            nombre, medida = re.fullmatch(r"(.*?)( \([^()]*\))?", descripcion).groups()
            descripcion = f"{nombre} en {esperado}{medida or ''}"
            agregados[f"{nombre} -> {esperado}"] += 1
        elif escrito[1].upper().replace("AISI ", "AISI") != esperado:
            contradicciones[f"color de {esperado}, dice {escrito[1]}: {descripcion.split(' (')[0]}"] += 1
        valor = precio.value if isinstance(precio.value, (int, float)) else 0
        datos = (descripcion, round(valor * args.dolar, 2) or None)
        if clave in productos:
            if productos[clave] != datos:
                raise SystemExit(f"Código repetido con otros datos: {clave}")
            repetidos.append(clave)
        productos[clave] = datos

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "TUBULON"
    hoja.append(["Código", "Descripción", "Precio de lista"])
    for codigo, datos in productos.items():
        hoja.append([codigo, *datos])
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (18, 90, 18)):
        hoja.column_dimensions[columna].width = ancho
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "TUBULON_normalizado.xlsx")

    print(f"{len(productos)} productos")
    print("Repetidos iguales, queda uno:", ", ".join(repetidos) or "ninguno")
    for titulo, cuenta in (("Material agregado", agregados), ("Contradicciones", contradicciones)):
        print(titulo, sum(cuenta.values()), *(f"\n  {n} {t}" for t, n in cuenta.items()))
    sin_precio = [c for c, d in productos.items() if d[1] is None]
    print("Sin precio", len(sin_precio), dict(Counter(productos[c][0].split(" (")[0] for c in sin_precio)))


if __name__ == "__main__":
    main()
