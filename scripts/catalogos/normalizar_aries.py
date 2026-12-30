"""
Normaliza la lista de precios de ARIES para el importador de "Pedidos a proveedores".

    pip install openpyxl
    python normalizar_aries.py LISTA.xlsx --salida CARPETA [--control CONTROL_ANTERIOR.xlsx] [--dolar 1234.50]

Genera dos archivos:
  ARIES_normalizado.xlsx  Código | Descripción | Precio de lista. Es el que se importa.
  ARIES_control.xlsx      Detalle de cada producto, renglones para revisar y registro de códigos. No se importa.

Los códigos internos (ARI-0001...) son permanentes: en cada actualización hay que pasar con --control el
último ARIES_control.xlsx, que trae los ya asignados. Sin él se numera desde cero.
Si Aries le cambia el nombre a un producto, para que conserve su código se corrige su descripción en la hoja
"Códigos" del control anterior antes de procesar la lista nueva.

El precio va siempre en pesos y sin IVA, calculado desde la lista original y redondeado una sola vez, al final:
  - TYROLIT: se le resta la bonificación indicada en cada renglón. No hay que volver a cargarla en la aplicación.
  - Dólares: se multiplican por la cotización de --dolar. Sin ella quedan sin precio.
  - Bonificaciones de otras marcas: no se aplican, se avisan en la hoja "Revisar".
"""
import argparse
import re
from collections import defaultdict
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import openpyxl
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter

# Título de la lista → (qué se antepone, qué se quita del renglón, qué se agrega al final).
# Con el título solo no alcanza: "TURBO 115" o "DISCO PLANO 115 G40-FIBRA-OX. AL." se repiten entre líneas.
RUBROS = [
    (r"TELA ESMERIL", "TELA ESMERIL", "", ""),
    (r"LIJA AL AGUA \(", "LIJA AL AGUA", "", ""),
    (r"LIJA ANTI-EMPASTE", "LIJA ANTI-EMPASTE", "", ""),
    (r"DISCO FLAP RESPALDO NYLON", "DISCO FLAP NYLON ZIRCONIO", "", ""),
    (r"DISCO FLAP CURVO", "DISCO FLAP CURVO ZIRCONIO", "", ""),
    (r"DISCO FLAP PULIDOR", "DISCO FLAP PULIDOR", "", ""),
    (r"DISCO STRIP", "DISCO STRIP CS TIPO CHAUPINT", r"^D STRIP", ""),
    (r"RUEDA STRIP", "RUEDA STRIP", r"^R STRIP", "CON EJE P/TALADRO"),
    (r"DISCO CON VELCRO", "DISCO CON VELCRO", "", ""),
    (r"BANDAS ANGOSTAS", "BANDA ANGOSTA P/CARPINTERIA", r"^BANDA", ""),
    (r"BANDA LIJA .*DE BANCO", "BANDA LIJA", r"^BANDA", "P/LIJADORA DE BANCO"),
    (r"BANDA LIJA .*PORTATILES", "BANDA LIJA", r"^BANDA", "P/LIJADORA PORTATIL"),
    (r"(MINI|RUEDA) FLAP$", "", "", ""),
    (r"DISCOS PARA CIRCULAR", "DISCO P/CIRCULAR", "", ""),
    (r"CEPILLOS P/AMOLADORAS", "", "", "P/AMOLADORA ANGULAR"),
    (r"CEPILLOS P/TALADROS", "", "", "P/TALADRO"),
    (r"CEPILLOS P/ESMERIL", "", "", "P/ESMERIL MULTIBUJE"),
    (r"SIERRA COPA BIMETALICAS", "SIERRA COPA BIMETALICA", r"^SIERRA COPA", ""),
    (r"SOPORTE SIERRA COPA", "SOPORTE SIERRA COPA", r"^SOPORTE", ""),
    (r"MECHAS|PUNTAS PH2|CINCELES|DISCOS DE FIBRA|CINTAS METRICAS", "", "", ""),
    (r"DISCOS ULTRAFINOS .*NO CONTAMINANTES?", "DISCO ULTRAFINO CORTE METAL NO CONTAMINANTE", "", ""),
    (r"DISCOS ULTRAFINOS", "DISCO ULTRAFINO CORTE METAL", "", ""),
    (r"DISCOS C\. ?D\. PARA CORTE .*NO CONTAMINANTE", "DISCO CD CORTE METAL NO CONTAMINANTE", "", ""),
    (r"DISCOS C\. ?D\. PARA CORTE", "DISCO CD CORTE METAL", "", ""),
    (r"DISCOS C\. ?D\. PARA DESBASTE .*NO CONTAMINANTE", "DISCO CD DESBASTE METAL NO CONTAMINANTE", "", ""),
    (r"DISCOS C\. ?D\. PARA DESBASTE", "DISCO CD DESBASTE METAL", "", ""),
    (r"D\. SENSITIVOS .*2 MALLAS", "DISCO SENSITIVO 2 MALLAS", "", ""),
    (r"D\. SENSITIVOS", "DISCO SENSITIVO OX. AL.", "", ""),
    (r"LINEA ECO-BASIC", "DISCO 2 EN 1", "", ""),
    (r"OXIDO DE ALUMINIO \(GRIS\)", "RUEDA RECTA OXIDO DE ALUMINIO GRIS", r"^RR", ""),
    (r"CARBURO DE SILICIO \(VERDE\)", "RUEDA RECTA CARBURO DE SILICIO VERDE", r"^RR", ""),
    (r"DISCOS DIAMANTADOS STANDARD", "DISCO DIAMANTADO STANDARD", "", "PASTILLA 10MM"),
    (r"DISCOS DIAMANTADOS BASIC", "DISCO DIAMANTADO BASIC", "", "PASTILLA 7MM"),
    (r"DISCOS DIAMANTADOS PREMIUM", "DISCO DIAMANTADO PREMIUM", r" PREMIUM$", ""),
    (r"COPA DIAMANTADAS", "COPA DIAMANTADA", r"^COPA", ""),
    (r"CARB\. SILICIO NYLON", "DISCO FLAP", r"^DISCO", "P/VIDRIO Y MARMOL"),
    (r"ESTANDARD - NYLON PLANOS", "DISCO FLAP ESTANDARD", r"^DISCO", ""),
    (r"DISCOS FLAPS BASIC", "DISCO FLAP BASIC", r"^DISCO", ""),
    (r"DISCOS FLAPS ECO BASIC .*INOX", "DISCO FLAP ECO BASIC", r"^DISCO", "INOX"),
    (r"DISCOS FLAPS ECO BASIC", "DISCO FLAP ECO BASIC", r"^DISCO", ""),
    (r"CINTAS DE ENMASCARAR TYROLIT AZUL", "CINTA DE ENMASCARAR TYROLIT AZUL", r"^CINTA", ""),
    (r"CINTAS DE ENMASCARAR TYROLIT USO GRAL", "CINTA DE ENMASCARAR TYROLIT USO GRAL.", r"^CINTA", ""),
    (r"DISCOS FLAPS STINGRAY", "DISCO FLAP", "", ""),
    (r"LIJAS AL AGUA - EN SECO", "LIJA AL AGUA/EN SECO 2 EN 1 SIA/SUNMIGHT", "", ""),
    (r"LIJAS AL AGUA - MICRO", "LIJA AL AGUA MICROGRANO SIA/SUNMIGHT", "", ""),
    (r"DISCOS C/VELCRO", "DISCO CON VELCRO SIA/SUNMIGHT", "", ""),
    (r"DISCOS ESPUMA SIA", "DISCO ESPUMA SIA VELVET P/PULIDO", "", ""),
    (r"ESPONJA SIA", "ESPONJA SIA P/LIJADO MANUAL", "", ""),
    (r"DISCOS SIASTRIP", "DISCO SIASTRIP CS TIPO CHAU PINT", r"^DISCO| SIA STRIP$", ""),
    (r"HOJA DE FIBRA", "HOJA DE FIBRA TIPO MORTIMER", r"^HOJA MORTIMER", ""),
    (r"BANDAS MANGUITOS", "BANDA MANGUITO ZIRCONIO", r"^BDA", ""),
    (r"CEPILLOS MANUALES CALABRO", "", "", "CALABRO"),
    (r"POLEAS|HAND PAD|PLATO ARPAD|PLATO PAD FIBRA", "", "", ""),
    (r"INTERPAD", "", "", "P/PLATO ROTO ORBITAL"),
    (r"PLATO PAD ROTO ORBITAL", "PLATO PAD ROTO ORBITAL 125MM", r"^PLATO PAD| 125MM$", ""),
    (r"CIRCULARES RECTOS RIZADOS .*BANCO", "CEPILLO FPL CIRCULAR RECTO RIZADO P/MAQUINA DE BANCO", "", ""),
    (r"CIRCULARES RECTOS RIZADOS", "CEPILLO FPL CIRCULAR RECTO RIZADO P/AMOLADORA ANGULAR", "", ""),
    (r"CIRCULARES CONICOS RIZADOS", "CEPILLO FPL CIRCULAR CONICO RIZADO P/AMOLADORA", "", ""),
    (r"RIZADOS CON VASTAGO", "CEPILLO FPL RIZADO VASTAGO 6MM", "", ""),
    (r"CIRCULARES RECTOS TRENZADOS DOBLES", "CEPILLO FPL CIRCULAR RECTO TRENZADO DOBLE P/MAQUINA DE BANCO", "", ""),
    (r"CIRCULARES RECTOS TRENZADOS", "CEPILLO FPL CIRCULAR RECTO TRENZADO P/AMOLADORA ANGULAR", "", ""),
    (r"PIPE - LINES", "CEPILLO FPL PIPE-LINE P/AMOLADORA ANGULAR", "", ""),
    (r"CIRCULARES CONICOS TRENZADOS", "CEPILLO FPL CIRCULAR CONICO TRENZADO P/AMOLADORA FRONTAL", "", ""),
    (r"CEPILLOS COPAS", "CEPILLO FPL COPA P/AMOLADORA FRONTAL", "", ""),
    (r"COPAS TRENZADAS", "CEPILLO FPL COPA TRENZADA", "", ""),
    (r"CEPILLOS MANUALES$", "CEPILLO FPL MANUAL", "", ""),
    (r"ELECTRODOS$", "ELECTRODO INDURA", r"^ELECTRODO -", ""),
    (r"ROLLO ALAMBRE MIG", "ALAMBRE MIG INDURA", r"^ALAMBRE", "ROLLO"),
]

# Títulos de las páginas con el logo de TYROLIT, la única marca a la que se le aplica la bonificación
TYROLIT = re.compile(
    r"DISCOS ULTRAFINOS|DISCOS C\. ?D\.|D\. SENSITIVOS|LINEA ECO-BASIC|OXIDO DE ALUMINIO \(GRIS\)"
    r"|CARBURO DE SILICIO \(VERDE\)|DISCOS DIAMANTADOS|COPA DIAMANTADAS|CARB\. SILICIO NYLON"
    r"|ESTANDARD - NYLON PLANOS|DISCOS FLAPS (ECO )?BASIC|CINTAS DE ENMASCARAR TYROLIT"
)

# Contradicciones del original que un programa no puede detectar solo. Se avisan mientras sigan escritas así.
NOTAS = {
    'POLEA EXPANSIBLE Ø 150mm (5")': "Las medidas no coinciden: 5\" son 127 mm y 150 mm son 6\".",
    "Ø115 M15 Inoxidable 14007": "Dice rosca M15; el Ø115 anterior, del mismo tipo, es M14.",
    "Ø115 22 Templado 150105 C9 24": "Dice Ø115, pero el código 150105 corresponde a los cepillos de Ø150.",
    "Ø150  150105 M14": "No indica el material.",
}

GRANOS = re.compile(r"(\bGR |\bZ)(\d+(?: ?[-/] ?\d+)+)")
CODIGO_FPL = re.compile(r"^(.*?(?:LATONADO|TEMPLADO|INOXIDABLE|BRONCE|ACERO)) ?((?:C ?)?\d.*)$|^(Ø\d+) (\d{6} \w+)$")


def limpiar(valor):
    return re.sub(r"\s+", " ", str(valor if valor is not None else "")).strip()


def mayusculas(texto):
    texto = re.sub(r"\s*NUEVO ?!+|\s*ECONOMICO ?!+", "", limpiar(texto).upper())
    texto = re.sub(r"\b(RAPIDO|COPA|BAS)(?=\d)", r"\1 ", texto)  # "RAPIDO4,75"
    texto = re.sub(r"(?<=\d)CIRC\.", " CIRC.", texto)
    texto = re.sub(r"\bG(\d+) ?-", r"GR \1 ", texto)  # "115 G60 -NYLON"
    return limpiar(texto)


def clave(descripcion):
    return re.sub(r"[^A-Z0-9Ø,./]+", " ", descripcion.upper()).strip()


def separar_granos(texto):
    """[(texto, grano)] y un aviso. Una enumeración es un producto por grano; un rango queda entero."""
    lista = GRANOS.search(texto)
    if not lista:
        return [texto], "Un solo renglón para un rango de granos" if re.search(r"GR \d+ AL \d+", texto) else None
    granos, aviso = [], None
    for grano in re.split(r" ?[-/] ?", lista[2]):
        if len(grano) == 6:  # "150180": falta el guion
            aviso = f"Falta un guion en “{grano}”: se leyó {grano[:3]} y {grano[3:]}"
            granos += [grano[:3], grano[3:]]
        else:
            granos.append(grano)
    if len(granos) == 2 and ("/" in lista[2] or int(granos[1]) > int(granos[0]) * 3):
        return [texto], "Un solo renglón para un rango de granos"
    return [texto[: lista.start(2)] + grano + texto[lista.end(2) :] for grano in granos], aviso


def leer_lista(ruta):
    """Renglones con producto: título, texto, precio (Decimal o None), moneda, bonificación, etc."""
    hoja = openpyxl.load_workbook(ruta, data_only=True).worksheets[0]
    renglones, titulo, empezo = [], "", False
    for fila in hoja.iter_rows(min_col=2, max_col=6):
        texto, precio, bonif, nota, cantidad = (celda.value for celda in fila)
        es_encabezado = limpiar(precio).upper() == "P. LISTA"
        empezo = empezo or es_encabezado
        if not empezo or not limpiar(texto):
            continue
        if es_encabezado or all(v is None for v in (precio, bonif, nota, cantidad)):
            titulo = re.sub(r"\s*NUEVO ?!+\s*|\s*ECONOMICO ?!+\s*", "", limpiar(texto).upper())
            continue
        numero = isinstance(precio, (int, float))
        formato_usd = numero and re.search(r"USD|U\$S|US\$", fila[1].number_format)
        renglones.append(
            {
                "fila": fila[0].row,
                "titulo": titulo,
                "texto": str(texto).strip(),
                "precio": Decimal(repr(precio)) if numero and precio > 0 else None,
                "precio_original": precio,
                "moneda": "USD" if formato_usd or limpiar(nota).upper() == "OFICIAL" else "ARS",
                "moneda_dudosa": numero and not formato_usd and limpiar(nota).upper() == "OFICIAL",
                "bonif": bonif,
                "nota": limpiar(nota),
                "cantidad": limpiar(cantidad).removesuffix(".0"),
            }
        )
    fechas = [c.value for f in hoja.iter_rows(max_row=8) for c in f if hasattr(c.value, "strftime")]
    return hoja.title, fechas[0] if fechas else None, renglones


def describir(renglon):
    """[(código original o None, descripción)] y avisos"""
    avisos = []
    texto = mayusculas(renglon["texto"])
    regla = next((r for r in RUBROS if re.search("^" + r[0], renglon["titulo"])), None)
    if not regla:
        avisos.append(f"Título nuevo, sin regla en el script: “{renglon['titulo']}”")
        regla = ("", renglon["titulo"], "", "")
    _, antes, quitar, despues = regla

    codigo = None
    if "FPL" in antes:
        partes = CODIGO_FPL.match(texto)
        if partes:
            texto, codigo = (partes[1], partes[2]) if partes[1] else (partes[3], partes[4])
        else:
            avisos.append("Cepillo FPL sin código reconocible: lleva código interno")
    if quitar:
        texto = limpiar(re.sub(quitar, "", texto))
    if "INDURA" in antes:
        despues = limpiar(f"{despues} {renglon['cantidad']}") if despues else ""
        texto = texto.replace(" - ", " ")
    variantes, aviso = separar_granos(texto)
    if aviso:
        avisos.append(aviso)
    return [(codigo, limpiar(f"{antes} {v} {despues}")) for v in variantes], avisos


def leer_registro(ruta):
    """{clave: (código, descripción)} de la hoja "Códigos" del control anterior"""
    if not ruta:
        return {}
    filas = openpyxl.load_workbook(ruta)["Códigos"].iter_rows(min_row=2, max_col=2, values_only=True)
    registro = {}
    for codigo, descripcion in filas:
        if codigo and clave(descripcion) in registro:
            raise SystemExit(f"El control anterior tiene dos códigos para “{descripcion}”")
        if codigo:
            registro[clave(descripcion)] = (codigo, descripcion)
    if len({codigo for codigo, _ in registro.values()}) != len(registro):
        raise SystemExit("El control anterior tiene códigos repetidos")
    return registro


def precio_neto(r, dolar):
    """Pesos, sin IVA y con la bonificación de TYROLIT. None si no tiene precio o falta la cotización."""
    precio = r["precio"]
    if precio is None or (r["moneda"] == "USD" and not dolar):
        return None
    if r["moneda"] == "USD":
        precio *= dolar
    if r["bonif_aplicada"]:
        precio *= 1 - r["bonif_aplicada"]
    return precio.quantize(Decimal("0.01"), ROUND_HALF_UP)


def procesar(renglones, registro, dolar):
    productos, revisar = [], []
    avisar = lambda r, motivo: revisar.append((motivo, r["fila"], r["texto"], r["precio_original"]))
    vistos = {}
    for r in renglones:
        variantes, avisos = describir(r)
        for aviso in avisos:
            avisar(r, aviso)
        if r["texto"] in NOTAS:
            avisar(r, NOTAS[r["texto"]])
        if r["moneda_dudosa"]:
            avisar(r, "Dice OFICIAL, como los precios en dólares, pero la celda tiene formato de pesos: se tomó como dólares")
        tiene_bonif = isinstance(r["bonif"], (int, float)) and r["bonif"] > 0
        if tiene_bonif and r["bonif"] >= 1:
            raise SystemExit(f"Bonificación inválida en la fila {r['fila']}: {r['bonif']}")
        es_tyrolit = bool(TYROLIT.match(r["titulo"]))
        r["bonif_aplicada"] = Decimal(repr(r["bonif"])) if tiene_bonif and es_tyrolit else None
        if tiene_bonif and not es_tyrolit and r["precio"] is not None:
            avisar(r, f"Bonificación de {r['bonif']:.0%} sin aplicar: no es TYROLIT")
        if r["precio"] is None:
            avisar(r, "Sin precio en la lista")
        elif re.search(r"S/ ?STOCK", r["nota"], re.I):
            avisar(r, "Tiene precio, pero figura sin stock")
        if r["precio"] is not None and r["bonif"] is None:
            avisar(r, "No indica bonificación ni “Neto + IVA”")
        for codigo, descripcion in variantes:
            previo = vistos.get(codigo or clave(descripcion))
            if previo and previo["precio"] == r["precio"] and previo["descripcion"] == descripcion:
                avisar(r, f"“{descripcion}” ya figura en la fila {previo['fila']} con el mismo precio: queda una sola vez")
                continue
            if previo and codigo:
                raise SystemExit(f"Código original repetido con otros datos: {codigo} (filas {previo['fila']} y {r['fila']})")
            producto = {**r, "codigo": codigo, "descripcion": descripcion}
            vistos[codigo or clave(descripcion)] = previo or producto
            productos.append(producto)

    # Mismo nombre: con códigos originales se distinguen por el código; sin ellos, por el orden en la lista
    iguales = defaultdict(list)
    for p in productos:
        iguales[clave(p["descripcion"])].append(p)
    for grupo in (g for g in iguales.values() if len(g) > 1):
        for n, p in enumerate(grupo, 1):
            if p["codigo"]:
                p["descripcion"] += f" MOD. {p['codigo']}"
            else:
                otras = ", ".join(str(o["fila"]) for o in grupo if o is not p)
                avisar(p, f"Mismo producto con otro precio en la fila {otras}: hay que confirmar la medida")
                p["descripcion"] += f" (RENGLON {n} DE {len(grupo)}, VERIFICAR MEDIDA)"

    ultimo = max((int(c.split("-")[1]) for c, _ in registro.values()), default=0)
    nuevos = []
    for p in productos:
        p["precio_final"] = precio_neto(p, dolar)
        if p["codigo"]:
            p["origen"] = "Original FPL"
            continue
        p["origen"] = "Interno"
        k = clave(p["descripcion"])
        if k not in registro:
            ultimo += 1
            registro[k] = (f"ARI-{ultimo:04d}", p["descripcion"])
            nuevos.append(p)
        p["codigo"] = registro[k][0]
    usados = {p["codigo"] for p in productos}
    assert len(usados) == len(productos), "Hay códigos repetidos"
    ausentes = [(c, d) for c, d in registro.values() if c not in usados]
    return productos, revisar, nuevos, ausentes


def hoja_con(libro, titulo, encabezados, filas, anchos):
    hoja = libro.create_sheet(titulo)
    hoja.append(encabezados)
    for fila in filas:
        hoja.append(fila)
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for i, ancho in enumerate(anchos, 1):
        hoja.column_dimensions[get_column_letter(i)].width = ancho
        if "ódigo" in encabezados[i - 1]:
            for (celda,) in hoja.iter_rows(min_row=2, min_col=i, max_col=i):
                celda.number_format = "@"  # texto: "14030" no debe volverse número
        if "recio" in encabezados[i - 1]:
            for (celda,) in hoja.iter_rows(min_row=2, min_col=i, max_col=i):
                celda.number_format = "#,##0.00"
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    return hoja


def libro_vacio():
    libro = openpyxl.Workbook()
    libro.remove(libro.active)
    return libro


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista de precios de ARIES")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    opciones.add_argument("--control", help="último ARIES_control.xlsx, para conservar los códigos")
    opciones.add_argument("--dolar", type=Decimal, help="cotización para pasar a pesos los precios en dólares")
    args = opciones.parse_args()

    nombre_hoja, fecha, renglones = leer_lista(args.lista)
    registro = leer_registro(args.control)
    productos, revisar, nuevos, ausentes = procesar(renglones, registro, args.dolar)
    numero = lambda valor: None if valor is None else float(valor)

    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro = libro_vacio()
    hoja_con(
        libro,
        "ARIES",
        ["Código", "Descripción", "Precio de lista"],
        [(p["codigo"], p["descripcion"], numero(p["precio_final"])) for p in productos],
        [16, 95, 18],
    )
    libro.save(salida / "ARIES_normalizado.xlsx")

    control = libro_vacio()
    hoja_con(
        control,
        "Detalle",
        ["Código", "Origen del código", "Descripción", "Precio importado", "Precio original", "Moneda", "Bonificación",
         "Cant.", "Nota de la lista", "Fila", "Título en la lista", "Texto original"],
        [
            (p["codigo"], p["origen"], p["descripcion"], numero(p["precio_final"]), p["precio_original"], p["moneda"],
             f"{p['bonif']:.0%}" if isinstance(p["bonif"], (int, float)) else p["bonif"], p["cantidad"], p["nota"],
             p["fila"], p["titulo"], p["texto"])
            for p in productos
        ],
        [16, 16, 85, 16, 16, 9, 14, 8, 18, 7, 50, 55],
    )
    hoja_con(control, "Revisar", ["Motivo", "Fila", "Texto original", "Precio original"], sorted(revisar), [85, 7, 60, 16])
    hoja_con(control, "Códigos", ["Código", "Descripción"], sorted(registro.values()), [16, 95])
    control.save(salida / "ARIES_control.xlsx")

    print(f"Hoja “{nombre_hoja}”, fecha {fecha:%d/%m/%Y}" if fecha else f"Hoja “{nombre_hoja}”, sin fecha")
    print(f"{len(renglones)} renglones → {len(productos)} productos")
    for moneda in ("ARS", "USD"):
        propios = [p for p in productos if p["moneda"] == moneda]
        print(f"  {moneda}: {len(propios)}, sin precio en la lista: {sum(p['precio'] is None for p in propios)}")
    print(f"  Con bonificación TYROLIT aplicada: {sum(bool(p['bonif_aplicada'] and p['precio_final']) for p in productos)}")
    print(f"  Convertidos de dólares: {sum(p['moneda'] == 'USD' and p['precio_final'] is not None for p in productos)}")
    print(f"  Se importan sin precio: {sum(p['precio_final'] is None for p in productos)}")
    print(f"  Códigos originales: {sum(p['origen'] != 'Interno' for p in productos)}, internos nuevos: {len(nuevos)}")
    if args.control:
        for titulo, lista in (("Nuevos", [(p["codigo"], p["descripcion"]) for p in nuevos]), ("Ya no figuran", ausentes)):
            print(f"{titulo}: {len(lista)}")
            for codigo, descripcion in lista:
                print(f"  {codigo}  {descripcion}")
    print(f"Para revisar: {len(revisar)} (hoja “Revisar” del control)")


if __name__ == "__main__":
    main()
