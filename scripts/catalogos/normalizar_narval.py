"""
Normaliza la lista de NARVAL (remaches) para el importador de "Pedidos a proveedores".

    pip install openpyxl xlrd
    python normalizar_narval.py LISTA.xls --euro 1815 --salida CARPETA

Cada hoja tiene su función. Los remaches importados están en euros y se pasan a pesos; el resto ya está en pesos.
Los precios por millar se dejan por millar. Al final avisa si quedó algún importe sin leer: en ese caso
NARVAL cambió la hoja y hay que revisar su función.

Los códigos internos se arman con el tipo y la medida (DH-NAR-CH-3.5x6), o con un número calculado
a partir del nombre en remachadoras y repuestos: el mismo producto recibe siempre el mismo código.
"""
import argparse
import re
import zlib
from pathlib import Path

import openpyxl
import xlrd
from openpyxl.styles import Font

MILLAR = " (x 1000 unid.)"
NACIONALES = {
    1: ("CH", "CABEZA CHATA"),
    2: ("CHN", "CABEZA CHATA COLOR NEGRO"),
    3: ("AA", "ALA ANCHA"),
    4: ("RED", "CABEZA REDONDA"),
    5: ("FRE", "CABEZA FRESADA"),
}
DIAMETRO_Y_LARGO = re.compile(r"(?:(\d+(?:\.\d+)?) )?\bX (\d+)")


class Lista:
    def __init__(self, ruta, euro):
        self.libro, self.euro, self.leidas, self.productos = xlrd.open_workbook(ruta), euro, set(), {}

    def texto(self, fila, columna):
        return " ".join(str(self.hoja.cell_value(fila - 1, columna)).split())

    def importe(self, fila, columna):
        valor = self.hoja.cell_value(fila - 1, columna) if columna < self.hoja.ncols else ""
        if isinstance(valor, float) and valor > 0:
            self.leidas.add((self.hoja.name, fila, columna))
            return valor
        return None

    def agregar(self, codigo, descripcion, precio, euros=False):
        if precio is None:
            return
        if codigo in self.productos:
            raise SystemExit(f"Código repetido: {codigo}")
        self.productos[codigo] = (descripcion, round(precio * self.euro if euros else precio, 2))

    def medidas(self, filas):
        """(fila, "3.5x6"): el diámetro figura solo en la primera fila de cada grupo"""
        diametro = None
        for fila in filas:
            partes = DIAMETRO_Y_LARGO.search(self.texto(fila, 0))
            diametro = partes[1] or diametro
            yield fila, f"{diametro}x{partes[2]}"

    def nacionales(self):
        for fila, medida in self.medidas(range(13, 49)):
            for columna, (tipo, nombre) in NACIONALES.items():
                self.agregar(f"DH-NAR-{tipo}-{medida}", f"REMACHE RÁPIDO {nombre} {medida.replace('x', ' x ')}{MILLAR}", self.importe(fila, columna))
        tipo, nombre = "COB", "REMACHE DE COBRE P/ZINGUERÍA"
        for fila in range(13, 49):  # la medida, y debajo su precio
            if self.texto(fila, 6) == "REM ALUMINIO":
                tipo, nombre = "ALU", "REMACHE DE ALUMINIO ESPECIAL"
            medida = re.fullmatch(r"([\d,]+) X ([\d,]+)", self.texto(fila, 6))
            if medida:
                a, b = (n.replace(",", ".") for n in medida.groups())
                self.agregar(f"DH-NAR-{tipo}-{a}x{b}", f"{nombre} {a} x {b}{MILLAR}", self.importe(fila + 1, 6))

    def exhibidor(self):
        unidades = pack = None
        for fila, medida in self.medidas(range(11, 47)):
            unidades = (re.search(r"\d+", self.texto(fila, 1)) or [unidades])[0]
            pack = (re.search(r"\d+X(\d+)", self.texto(fila, 3)) or [None, pack])[1]
            nombre = f"REMACHE PARA EXHIBIDOR {medida.replace('x', ' x ')}"
            self.agregar(f"DH-NAR-BOX-{medida}", f"{nombre} BOX (x {unidades} unid.)", self.importe(fila, 2))
            # En 3.5x30 y 4x30 la caja es de 50, pero las comillas del pack repiten el "15X100" de más arriba
            contenido = f"15 x {pack} unid." if pack == unidades else "15 cajas"
            self.agregar(f"DH-NAR-PACK-{medida}", f"{nombre} PACK ({contenido})", self.importe(fila, 4))
        precio = re.fullmatch(r"PRECIO DEL EXHIBIDOR COMPLETO: \$ ([\d.]+)", self.texto(47, 0))
        self.agregar(
            "DH-NAR-EXHIBIDOR-1",
            f"EXHIBIDOR DE REMACHES COMPLETO {self.texto(48, 0)}",
            float(precio[1].replace(".", "")),
        )

    def importados(self, nombre, filas, medida, precio):
        """La celda trae dos códigos: el corto va como código y el otro en la descripción"""
        for fila in filas:
            if self.texto(fila, 0):
                corto, largo = re.fullmatch(r"([A-Z]+ \d+)(?: ([A-Z] \d+ D))?", self.texto(fila, 0)).groups()
                tamano = self.texto(fila, medida).replace(",", ".").replace("X", "x")
                self.agregar(corto, f"{nombre} {tamano}{f' cód. {largo}' if largo else ''}{MILLAR}", self.importe(fila, precio), True)

    def ala_ancha_y_tuercas(self):
        for fila in range(16, 21):
            a, b, cabeza = re.match(r"([\d.,]+) X (\d+) \( DIAM\.CAB\. (\d+)", self.texto(fila, 0)).groups()
            a = a.replace(",", ".")
            self.agregar(
                f"DH-NAR-AAI-{a}x{b}", f"REMACHE ALA ANCHA IMPORTADO {a} x {b} DIÁM. CAB. {cabeza} mm{MILLAR}", self.importe(fila, 4), True
            )
        for fila in range(28, 37):
            medida = self.texto(fila, 1).replace("T/Remaches", "").strip()
            self.agregar(self.texto(fila, 0), f"TUERCA REMACHE IMPORTADA {medida}{MILLAR}", self.importe(fila, 4), True)

    def remachadoras_y_arandelas(self):
        for fila in range(13, 19):
            self.con_nombre("REMACHADORA", self.texto(fila, 0).replace("E C O", "ECO").replace(" - ", "-"), self.importe(fila, 4))
        for filas, columna, precio, tipo, nombre in (
            (range(32, 39), 0, 2, "EST", "ARANDELA ESTRELLA DENTADO EXTERIOR O INTERIOR"),
            (range(41, 47), 0, 2, "FIB", "ARANDELA AISLANTE EN FIBRA ROJA"),
            (range(32, 37), 3, 5, "PLA", "ARANDELA PLANA EN HIERRO CINCADA CHAPA D/DECAP."),
            (range(41, 46), 3, 5, "CUN", "ARANDELA CUNA O CUBETA EN HIERRO CINCADA"),
        ):
            for fila in filas:
                medida = self.texto(fila, columna)
                self.agregar(
                    f"DH-NAR-{tipo}-{medida.replace('NRO: ', '')}",
                    f"{nombre} {medida.replace('NRO:', 'N°')}{'' if 'NRO' in medida else chr(34)}{MILLAR}",
                    self.importe(fila, precio),
                )

    def repuestos(self):
        for columna in (0, 2):
            for fila in range(14, 38):
                self.con_nombre("REPUESTO DE REMACHADORA", self.texto(fila, columna), self.importe(fila, columna + 1))

    def con_nombre(self, tipo, nombre, precio):
        descripcion = f"{tipo} {nombre}"
        self.agregar(f"DH-NAR-{zlib.crc32(descripcion.upper().encode()) % 10**6:06d}", descripcion, precio)

    def leer(self):
        lecturas = [
            self.nacionales,
            self.exhibidor,
            lambda: self.importados("REMACHE RÁPIDO IMPORTADO HIERRO ZINCADO", range(17, 43), 1, 3),
            lambda: self.importados("REMACHE IMPORTADO ACERO INOXIDABLE", range(17, 32), 2, 4),
            lambda: self.importados("REMACHE RÁPIDO ESTANCO IMPORTADO", range(20, 41), 1, 4),
            self.ala_ancha_y_tuercas,
            self.remachadoras_y_arandelas,
            self.repuestos,
        ]
        hojas = self.libro.sheets()
        if len(hojas) != len(lecturas):
            raise SystemExit(f"Se esperaban {len(lecturas)} hojas y hay {len(hojas)}")
        for self.hoja, lectura in zip(hojas, lecturas):
            lectura()

    def sin_leer(self):
        for hoja in self.libro.sheets():
            for fila in range(hoja.nrows):
                for columna in range(hoja.ncols):
                    if hoja.cell_type(fila, columna) == xlrd.XL_CELL_NUMBER and (hoja.name, fila + 1, columna) not in self.leidas:
                        yield f"{hoja.name} {xlrd.colname(columna)}{fila + 1}={hoja.cell_value(fila, columna)}"


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista de NARVAL")
    opciones.add_argument("lista")
    opciones.add_argument("--euro", type=float, required=True, help="pesos por euro")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    lista = Lista(args.lista, args.euro)
    lista.leer()

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "NARVAL"
    hoja.append(["Código", "Descripción", "Precio de lista"])
    for codigo, datos in lista.productos.items():
        hoja.append([codigo, *datos])
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (24, 90, 18)):
        hoja.column_dimensions[columna].width = ancho
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "NARVAL_normalizado.xlsx")

    print(f"{len(lista.productos)} productos")
    print("Importes sin leer:", ", ".join(lista.sin_leer()) or "ninguno")


if __name__ == "__main__":
    main()
