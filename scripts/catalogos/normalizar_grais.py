"""
Normaliza la lista general de GRAIS para el importador de "Pedidos a proveedores".

    pip install openpyxl
    python normalizar_grais.py LISTA.xlsx --salida CARPETA

La lista es una sola hoja con cientos de tablas distintas. BLOQUES describe cada una: filas, columna del código, columna
del precio y descripción. Si GRAIS mueve una tabla, el control final muestra las celdas que quedaron sin leer y hay que
corregir las filas de ese bloque.

En la descripción: {C} es la columna C de la fila, {C131} una celda fija, {C>} la fila siguiente, {#399} la fila 399 de la
columna actual, {C~} sin paréntesis externos, {C-} sin lo que está entre paréntesis y {C|a|b} cambia a por b.
Lo que está entre corchetes se omite si le falta algún dato.

Cuando la lista da precio por unidad y por pack se usa el del pack. Los productos sin código llevan uno interno,
DH-GRA-0000000, calculado con la descripción: el mismo producto recibe siempre el mismo.
"""
import argparse
import re
import zlib
from collections import defaultdict
from pathlib import Path

import openpyxl
from openpyxl.styles import Font
from openpyxl.utils import column_index_from_string, get_column_letter

INTERNO = None
# (filas, código, precio, descripción[, etiqueta para distinguir un código que GRAIS repite en otro producto])
F = [
    # Hojas 1 y 2: caños, sogas y mallas
    ("10-27,29,31", "C", "E", "CAÑO CRISTAL {D} (x mt, rollo 50m)"),
    ("28,30", "C", "E", "CAÑO CRISTAL {D} A.A. (x mt, rollo 50m)"),
    ("32-35", "C", "E", "CAÑO CRISTAL {D} (x mt, rollo 25m)"),
    ("39-54", "C", "E", "CAÑO HIDROCARBURO {D} (x mt, rollo 50m)"),
    ("59-62", "C", "E", "CAÑO RIEGO PANAMÁ {D} (x mt)"),
    ("10-13", "G", "J", "SOGA ENVAINADA {H} (x mt, {I~})"),
    ("17-31", "G", "I", "SOGA MULTIFILAMENTO DE POLIPROPILENO {H}[ rollo {K}] (x mt)"),
    ("17-31", "G", "J", "SOGA MULTIFILAMENTO DE POLIPROPILENO {H}[ rollo {K}] (x kg)", "KG"),
    ("33", INTERNO, "K", "SOGA DE ALGODÓN 4mm a 14mm rollos x 100m (x kg)"),
    ("36-39", INTERNO, "K", "SOGA SISAL {G} (x kg)"),
    ("43-45", "G", "J", "SOGA P/MOTOR EXPLOSIÓN {H} (x mt)"),
    ("48-52", "G", "I", "SOGA ELASTIZADA {H} (x mt)"),
    ("55-57", "G", "I", "HILO SISAL {H} (x kg)"),
    ("60", "G", "H", 'SAPITO REGADOR c/espiga 1/2" y 3/4"'),
    ("62", "J", "K", "MOSQUETÓN PLÁSTICO"),
    ("7-14", "O", "R", "CAÑO SOLYON AGUA-AIRE 300 lb Ø{P}mm (x mt, rollo {Q}m)"),
    ("8-11", "T", "W", "CAÑO SOLYON PRESIÓN HIDROCARBUROS 300 lb Ø{U}mm (x mt, rollo {V}m)"),
    ("17-18", "T", "W", "CAÑO SOLYON FUMIGACIÓN NR ALFA (para insecticidas tradicionales) 1200 lb Ø{U}mm (x mt, rollo {V}m)"),
    ("22-27", "T", "W", "CAÑO SOLYON ATÓXICO P.V.C. 300 lb Ø{U}mm (x mt, rollo {V}m)"),
    ("17-22", "O", "R", "CAÑO SOLYON SOLDADURA POR GASES[ {N}] {P} (x mt)"),
    ("27-31", "O", "R", "CAÑO SOLYON FUMIGACIÓN E.V.A (para insecticidas con hidrocarburos) 300 lb Ø{P}mm (x mt, rollo {Q}m)"),
    ("31", "U", "W", "CAÑO RIEGO SOLY TAC NO COLAPSABLE {V} (x mt, rollos x25m o 50m)"),
    ("33-35", "Q", "S", "CAÑO RIEGO SOLYON (Interior Blanco) {R} (x mt)", "RIEGO"),
    ("35", "U", "W", "CAÑO RIEGO ALL BLACK {V} (x mt)"),
    ("37-39", "P", "R", "CAÑO RIEGO REFORZADO ENTELADO AZUL {Q} (x mt, rollos {S})", "RIEGO"),
    ("38-39", "U", "W", "CAÑO RIEGO SOLY TAC CLUBES {V} {X} (x mt)"),
    ("41", "R", "W", "CAÑO SOLYON GAS ENVASADO {T} {U} (x mt, rollo {V}m)"),
    ("44-45", "R", "W", "MALLA DE CERRAMIENTO LIVIANO Verde, Negro o Blanco {S} (x mt, rollo {V}m)", "MALLA"),
    ("48-51", INTERNO, "W", "MALLA DE ADVERTENCIA {R} {T} (x rollo)"),
    ("57-60", "R", "W", "CAÑO PILETERO {S} {T} (x mt, rollo {V}m)"),
    ("64", "Q", "T", "MALLA SEGURIDAD NARANJA {R} {S} (x mt, rollo 45m)"),
    # Hojas 3 y 4: cintas, aislantes, tejidos y candados
    ("72-75", "C", "E", "CINTA PARA PERSIANA PANAMÁ {D} {F}", "PERSIANA"),
    ("78-81", "C", "F", 'CINTA AISLADORA TELA "AJEC" {D}'),
    ("84-88", "C", "F", 'CINTA EMBALAR "DOBLE A" {D}'),
    ("90-94,96-99", "C", "F", 'CINTA DE ENMASCARAR "DOBLE A" {D}'),
    ("101-104", "C", "F", 'CINTA DE ENMASCARAR "DOBLE A" AZUL {D}'),
    ("106", INTERNO, "F", "CINTA MULTIPROPÓSITO DUCTAPE AA {D}"),
    ("110", "C", "F", "CINTA ADHESIVA DE ALUMINIO PARA REFRIGERACIÓN {D}"),
    ("113-114", "C", "F", "CINTA AISLADORA DE PVC P/REFRIGERACIÓN 70mm x 20m {D}"),
    ("117-119", "C", "F", 'CINTA AISLADORA "TACSA" L-15 Plus {D} (x unidad, paquete x 10 rollos)'),
    ("121", "C", "F", 'CINTA AISLADORA SIN ADHESIVO "TACSA" {D}'),
    ("123-125", "C", "F", 'CINTA AISLADORA "TACSA" {D}'),
    ("128-130", "C", "F", "CINTA DE PELIGRO PESADA {D}"),
    ("133-134", "C", "F", "CINTA DE PELIGRO LIVIANA {D} {E}"),
    ("72-77", "H", "K", "CINTA DE TEFLÓN 0,005 Nacional {I}"),
    ("78", "H", "K", "TEFLÓN {I}"),
    ("82-88", "H", "J", "CINTA DE TEFLÓN ALTA DENSIDAD 0,075 Nacional {I}"),
    ("92-96", "H", "J", "CINTA DE TEFLÓN PETROLERA 0,01 Nacional {I}"),
    ("99-102", "H", "J", "CINTA DE TEFLÓN A.D. 0,075 ECONÓMICA {I}"),
    ("104-107", "H", "K", "CÁÑAMO PEINADO {I}"),
    ("110-115", "H", "K", "CINTA PASACABLES DE NYLON {I}"),
    ("117-118", "H", "K", "CABLE DE ACERO FORRADO {I}"),
    ("120", "H", "K", "ALAMBRE FORRADO {I}"),
    ("123", INTERNO, "K", "PIOLÍN DE ALGODÓN PARA ALBAÑIL en bobinas de 1k, medidas 18 a 144 (x kg)"),
    ("126", INTERNO, "K", "PIOLÍN DE ALGODÓN PARA ALBAÑIL medidas 21, 24 y 27, 10 ovillos x 50g (x paquete)"),
    ("130", "H", "K", "FILM STRECH {I}"),
    ("132", "H131", "K", "{I131} {I} (x rollo)"),
    ("72-75", "N", "Q", "PAPEL ADAMITE {O} (x rollo)"),
    ("77-80", "N", "Q", "PAPEL ADAMITE Fraccionado {O} (x rollo)"),
    ("85", "N", "P", "TEJIDO MOSQUITERO Fibra de Vidrio {O} (x mt)"),
    ("88-91", "N", "P", "TEJIDO MOSQUITERO Aluminio Liviano rollo 30m {O} (x mt)"),
    ("94-97", "N", "P", "TEJIDO MOSQUITERO Aluminio CICLON rollo 30,5m {O} (x mt)"),
    ("100-103", "N", "P", "TEJIDO MOSQUITERO Galvanizado rollo 30m {O} (x mt)"),
    ("107-116", "N", "Q", "TEJIDO MOSQUITERO Plástico SOLYON rollo 25m {O} {P} (x mt)"),
    ("119-127", "N", "P", "CANDADO DUBAI {O}"),
    ("130-134", "N", "P", "CANDADO ROTTWAILER {O}"),
    ("74", "S", "W", "PLACA AISLANTE DE CALOR (Rígido) {T}"),
    ("79-82", "S", "U", "CARTÓN AISLANTE MINERAL SIN AMIANTO 1,20x1,20m {T} (x hoja, venta por esqueleto)"),
    ("83", "S", "W", "{T} 56cmx85cm"),
    ("86", INTERNO, "W", "SOGA RETORCIDA DE FIBRA DE VIDRIO 2,0 a 25,0mm, códigos 10-202 a 10-225 (x kg)"),
    ("91-93", INTERNO, "W", "SOGA TRV FIBRA DE VIDRIO Cuadrada o Redonda, trenzada {S} (x kg)"),
    ("97", INTERNO, "W", "SOGA SRG FIBRA DE VIDRIO Retorcida Grafitada Lubricada 2,0 a 25,0mm, códigos 10-602 a 10-616 (x kg)"),
    ("102", INTERNO, "W", "EMPAQUETADURA SLG FIBRA DE VIDRIO Trenzada Cuadrada Lubricada y Grafitada 2,0 a 25,0mm, códigos 10-5002 a 10-5025 (x kg)"),
    ("107", INTERNO, "W", "EMPAQUETADURA SLT FIBRA DE VIDRIO Trenzada Cuadrada con PTFE 2,0 a 25,0mm, códigos 10-802 a 10-825 (x kg)"),
    ("111-112", "S", "W", "CINTA FIBRA DE VIDRIO {T} (x mt, rollo 30m)"),
    ("116-120", "S", "V", "TESNIT BA-R 202 Grafito c/Inserción Metálica 1500x1500mm {T}"),
    ("124-131", "S", "V", "JUNTA TESNIT BA 202 1500x1500mm {T}[ {U}]"),
    ("134", "S", "U", "BARBIJO (x 50u)"),
    # Hojas 5 y 6: remaches, varillas y guantes
    ("142-153", "C", "J", "{D} SABATINO"),
    ("154", "C", "J", "{D}"),
    ("157-172", "C", "E", "REMACHE DE ALUMINIO {D} (x 1000u)"),
    ("173-174", "C", "E", "REMACHE DE ALUMINIO {D} (x 500u)"),
    ("157-165,168-174", "G", "I", "REMACHE DE ALUMINIO {H} (x 500u)"),
    ("166-167,175-176", "G", "I", "REMACHE DE ALUMINIO {H} (x 250u)"),
    ("160-163", INTERNO, "K", "REMACHE DE ALUMINIO ALA ANCHA {J} (x 500u)"),
    ("179-192", "C", "E", "VARILLA ROSCADA {D} Natural (x unidad, embalaje {G~}u)"),
    ("179-192", "C", "F", "VARILLA ROSCADA {D} Zincada (x unidad, embalaje {G~}u)", "ZINC"),
    ("195-203", "C", "F", "VARILLA ROSCADA MÉTRICA {D|x25u|embalaje x25u} Natural"),
    ("195-203", "C", "G", "VARILLA ROSCADA MÉTRICA {D|x25u|embalaje x25u} Zincada", "ZINC"),
    ("183-194", "I", "K", "ARANDELA PLANA GALVANIZADA {J} bolsa x 2kg (x kg, {L}u x kg)"),
    ("206-209", "C", "H", "{D|Gte Desc.|GUANTE DESCARTABLE} {I~} (x 100u)"),
    ("211", "C", "J", "{D}"),
    ("142-160", "O", "V", "PRENTEX {P} (embalaje {U})", "GUANTE"),
    ("161-165", "O", "V", "PRENTEX {P}", "GUANTE"),
    ("166", "O", "V", "{P}"),
    ("169-178", "O", "V", "GUANTE DE P.V.C ENTELADO {P}"),
    ("181-187", "O", "V", "GUANTE TACOLÁTEX {P}[ {U}] (x unidad[, embalaje {T}])"),
    ("191-197", "O", "V", "GUANTE MAPA {P} (x unidad[, embalaje {T}])"),
    ("200-206", "O", "V", "GUANTE DE CUERO {P} (x unidad, venta x docena)"),
    ("207-210", "O", "V", "{P}[ {S}]"),
    ("211-212", "O", "V", "{P}"),
    ("213", "O", "V", "{P} (venta x docena)"),
    # Hojas 7 y 8: tuercas, sopletes, calefones y Brogas
    ("221-232", INTERNO, "D", "TUERCA WITHWORTH 1010 {C} (x 100u, caja {E~})"),
    ("222-232", INTERNO, "G", "TUERCA Gº5 {F} (x 100u, caja {H~})"),
    ("222-233", INTERNO, "J", "TUERCA AUTOFRENANTE Gº5 {I} (x 100u, caja {K~})"),
    ("236-244", INTERNO, "D", "TUERCA MILIMÉTRICA G8.8 {C} (x 100u, caja {E~})"),
    ("236-244", INTERNO, "H", "TUERCA MILIMÉTRICA AUTOFRENANTE {G} (x 100u, caja {I~})"),
    ("247", "C", "J", "BOTA {D} {G}"),
    ("248", "C", "J", "BOTA {D} (a pedido)"),
    ("249", "C", "J", "BOTA {D}"),
    ("252-256", "C", "F", "MOSQUETÓN CROMADO {D} {E}"),
    ("252", "H", "K", "RAFIA PARA CERCOS {I} (x mt)"),
    ("256", "H", "K", "PLAQUETA MEDIA SOMBRA 7,5cm (x 100u)"),
    ("259-261", "C", "I", "CALEFÓN DILUVIO {D}"),
    ("262", "C", "I", "DILUVIO {D}"),
    ("263-264", "C", "I", "DILUVIO {D} (embalaje x 6u)"),
    ("265-271", "C", "I", "DILUVIO {D}"),
    ("274-285", "C", "J", "BROGAS {D}"),
    ("219-223,225-227", "O", "W", "ALIGAS {P}"),
    ("219-223,225-227", "S", "W", "ALIGAS {T}"),
    ("224,228-238", "O", "W", "ALIGAS {P}[ {U}]"),
    ("239-241", "O", "S", "ALIGAS {P}"),
    ("239", "U", "W", "ALIGAS Barral Corto 10kg {V}"),
    ("240", "U", "W", "ALIGAS Barral Largo 10kg {V}"),
    ("241", "U", "W", "ALIGAS Barral Doble {V}"),
    ("242-246", "O", "W", "ALIGAS {P}[ {T}]"),
    ("248-249", "O", "W", "{P}"),
    ("253-255", "O", "W", "BROGAS {P} {S}"),
    ("256,260-261,264-266,269,277-278", "O", "W", "BROGAS {P}"),
    ("257-259", "O", "W", "BROGAS {P}"),
    ("257", "T", "W", "BROGAS Anafe 1 Hornalla Epoxi Blanco Gas Natural"),
    ("258", "T", "W", "BROGAS Anafe 2 Hornallas Epoxi Blanco Gas Natural"),
    ("259", "T", "W", "BROGAS Anafe 2 Hornallas Enlozado NEGRO GN"),
    ("262-263,267-268,270-271", "O", "W", "BROGAS {P} {U}"),
    ("272-276", "O", "W", "BROGAS {P}"),
    ("272-276", "U", "W", "BROGAS {P| GN| GE}"),
    ("283-286", "O", "W", "BROGAS Quemador para paellera {P}"),
    # Hojas 9 y 10: zócalos, raticidas, Penetrit y varios
    ("297-301", "D", "E", "ZÓCALO RAKETA PESADO Natural {C}m"),
    ("299-300", "F", "G", "ZÓCALO RAKETA PESADO Blanco {C}m"),
    ("298-301", "H", "I", "ZÓCALO RAKETA LIVIANO Natural {C}m"),
    ("299-301", "J", "K", "ZÓCALO RAKETA LIVIANO Blanco {C}m"),
    ("305-308", "C", "D", "ZÓCALO RAKETA C/CEPILLO Natural {B}m"),
    ("305-308", "F", "G", "ZÓCALO RAKETA C/CEPILLO Color {B}m"),
    ("305-308", "I", "K", "ZÓCALO RAKETA AUTOMÁTICO largo {J}m"),
    ("311-312,314-315", "C", "I", "BRUMOLINE {D}"),
    ("313,316", "C", "J", "BRUMOLINE {D}"),
    ("320-329", "C", "I", "MANCHESTER {D}[ {G}] (x unidad, embalaje {H})"),
    ("332-333", "C", "J", "{D} {G}[ {H}]"),
    ("334", "C", "J", "{D} {I}"),
    ("336-337", "C", "J", "{D} {H} ({I})"),
    ("338-342", "C", "J", "{D}"),
    ("347-352", "C", "G", "TELA MEDIA SOMBRA {D} {E} ancho {F} (rollo x 50m)"),
    ("355-360", "C", "H", "FRATACHO VOSS 2000 {D}"),
    ("361-362", "C", "H", "VOSS 2000 {D}"),
    ("356-357", "J", "L", "TRAMPA DE METAL {K}"),
    ("360-361", "J", "L", "TRAMPA DE MADERA FORTIN {K}"),
    ("301-306", "R", "X", "PENETRIT Desoxidante, lubricante, anticorrosivo {S} (pack x {V}u)"),
    ("307-308", "R", "X", "PENETRIT 10 Funciones {S} (pack x {V}u)"),
    ("309-311", "R", "X", "PENETRIT Lubricante multiuso {S} (pack x {V}u)"),
    ("313", "R", "X", "PENETRIT Lubricante con PTFE {S} (pack x {V}u)"),
    ("314", "R", "X", "PENETRIT Lubricante SECO {S} (pack x {V}u)"),
    ("315", "R", "X", "PENETROL TEXTIL {S} (pack x {V}u)"),
    ("316-317", "R", "X", "PENETRIT PARA ARMAS Lubricante, antiabrasivo, antidesgaste, antihumedad {S} (pack x {V}u)"),
    ("319-323", "R", "X", "PENETRIT Grasa de Litio {S} (pack x {V}u)"),
    ("324-326", "R", "X", "PENETRIT Grasa Grafitada {S} (pack x {V}u)"),
    ("327-328", "R", "X", "PENETRIT Grasa Amarilla {S} (pack x {V}u)"),
    ("329-332", "R", "X", "PENETRIT Grasa Rodamientos Ámbar {S} (pack x {V}u)"),
    ("333-340,342-345", "R", "X", "PENETRIT {S} (pack x {V}u)"),
    ("341", "R", "X", "PENETRIT Silicona 290g Aerosol: Cítricas 931, Lavanda 932, Bosques 933, Manzanas 934, Floral 935 (pack x {V}u)"),
    ("348-352", "T", "X", "PENETRIT BIKE {O} (pack x {V}u)"),
    ("356", "O", "Q", "GRAFITO EN POLVO {P}"),
    ("356", "S", "W", "{T} (x kg)"),
    ("359-362", "O", "U", "{P}[ {S}] {T}"),
    # Hojas 11 y 12: Grilon, Tecalan, terrajas y cortinas
    ("371-372", INTERNO, "E", "TANZA PARA BORDEADORA GRILON en bobina {C} diám. 1,50; 2,00; 2,50 y 3,00mm (x kg)"),
    ("373-374", INTERNO, "E", "TANZA PARA BORDEADORA GRILON en bobina {C} (x kg)"),
    ("377-380", "C", "E", "TANZA PARA BORDEADORA GRILON en madeja Redonda {D} x {G} (x rollo)"),
    ("377-380", "C", "F", "TANZA PARA BORDEADORA GRILON en madeja Cuadrada {D} x {G} (x rollo)", "CUAD"),
    ("383-390", INTERNO, "F", "GRILON (Poliamida 6) {C}[ {D}] (x kg)"),
    ("393", INTERNO, "D", "GRILON c/Carga (Sulfuro de Molibdeno) Redondo (x kg)"),
    ("393", INTERNO, "G", "GRILON c/Carga (Sulfuro de Molibdeno) Buje (x kg)"),
    ("393", INTERNO, "J", "GRILON c/Carga (Sulfuro de Molibdeno) Plancha (x kg)"),
    ("395", "C", "H", "{D}"),
    ("432-435", INTERNO, "C", "GRILON (Poliámida 6) ESPIRALADO {B} x 5,00m"),
    ("432-435", INTERNO, "D", "GRILON (Poliámida 6) ESPIRALADO {B} x 7,50m"),
    ("432-435", INTERNO, "E", "GRILON (Poliámida 6) ESPIRALADO {B} x 12,00m"),
    ("431-433", INTERNO, "K", "TEFLON BARRAS {G} (x kg)"),
    ("435", "G", "J", "TEFLON TUBOS x 300mm de largo (x kg)"),
    ("370-375", "J", "L", "CABEZAL DESMALEZADORA NTH {K}"),
    ("377", "H", "K", "{I} PARA BORDEADORA"),
    ("380-381", "H", "K", "TANZA PARA ALBAÑILERÍA NYTANYL SÚPER {I}"),
    ("382-391", "H", "K", 'TANZA PARA ALBAÑILERÍA NYTANYL SÚPER {I|" |Diám }'),
    ("369-370,372-374", "O", "V", "TERRAJA SANOGASS {P}[ {U}]"),
    ("371,376,378,386-391", "O", "V", "SANOGASS {P}"),
    ("379-385", "O", "V", "TERRAJA SANOGASS {P}"),
    ("375,377", "O", "R", "SANOGASS {P}"),
    ("375,377", "S", "V", "SANOGASS {T}"),
    ("392-393", "O", "S", "SANOGASS {P}"),
    ("392", "T", "V", "SANOGASS Lubricante p/Roscadora {U}"),
    ("393", "T", "V", "SANOGASS Pasta p/Roscar {U}"),
    ("396-401,404-409", "O", "V", "{P}"),
    ("402", "=61-0101", "V", "{P|Abierto/Cerrado|Abierto}"),
    ("402", "=61-0102", "V", "{P|Abierto/Cerrado|Cerrado}"),
    ("403", "=61-0103", "V", "{P|Abierto/Cerrado|Abierto}"),
    ("403", "=61-0104", "V", "{P|Abierto/Cerrado|Cerrado}"),
    ("412-415", "O", "V", "SOPORTE MÉNSULA BRONCEADO {P}"),
    ("412-415", "S", "V", "SOPORTE MÉNSULA BRONCEADO {P|Abierto|Cerrado}"),
    ("416-417", "O", "V", "{P}"),
    ("420", "N", "P", "PERCHA {O}"),
    ("420", "Q", "S", "PERCHA {R}"),
    ("420", "T", "V", "PERCHA {U}"),
    ("423-427", "N", "R", "{O|Oro|Símil Oro}"),
    ("423-427", "S", "W", "Pitón Símil Oro {T}"),
    ("430-434", "N", "R", "TENSOR {O}[ largo {Q}]"),
    ("430-435", "T", "V", "GRAMPA PRENSACABLES {U}"),
    # Hojas 13 y 14: tacos, pitones, precintos y fijaciones
    ("443-449", INTERNO, "E", "TACO DE NYLON PY {C|Tacos |}"),
    ("444-449", INTERNO, "H", "TACO DE NYLON PY {C-|Tacos |} Bolsa ({G})"),
    ("444-447", INTERNO, "K", "TACO DE NYLON PY {C-|Tacos |} Pote {J}"),
    ("452-454", "I", "L", "TACO P/YESO ESPIRAL {J}"),
    ("456-461", "C", "G", "TACO PYCK {D} {E}"),
    ("467-468", "C", "F", "TACO {D} c/Clavo Tornillo (x 25u)"),
    ("457-459", "I", "L", "TARUGO PARA PRECINTOS {J}"),
    ("473-474", "C", "F", "SOPORTE TRIÁNGULO PARA CUADROS {D} (x 200u)"),
    ("477-478", "C", "F", "SOPORTE DE CHAPA P/CUADROS {D} {E}"),
    ("481-486", "C", "F", "TACO CRECCHIO {D|Tacos |} Bolsa {E}"),
    ("489-491", "C", "F", "TACO P/LADRILLO HUECO LARGO CRECCHIO {D}"),
    ("494-498", "C", "F", "TACO CON TOPE CRECCHIO {D}"),
    ("500-503", "C", "F", "TACO CON TOPE CRECCHIO Bolsa {D|Tacos |}"),
    ("465-481", "H", "K", "PRECINTO DE NYLON CRECCHIO Natural o Negro {I} (x 100u)"),
    ("483-484", "H", "K", "PRECINTO DE NYLON CRECCHIO COLOR GRIS {I} (x 100u)"),
    ("487-491", INTERNO, "K", "PITÓN CRECCHIO Abierto, Cerrado o Escuadra {H}"),
    ("494-498", INTERNO, "K", "PITÓN CRECCHIO Con Tope Abierto, Cerrado o Escuadra {H}"),
    ("503-504", "H", "L", "TORNILLO P/INODORO {I} (x 100u, embalaje por 25 o 100u)"),
    ("441-443", "O", "V", "{P}"),
    ("445-459", "O", "V", "{P} (x {U})"),
    ("462-464", "O", "R", "GANCHO C/VIENTOS {P} (x {Q})"),
    ("463", "T", "W", "GANCHO C/VIENTOS CON ANCLAJE {U} (x {V})"),
    ("467-471,473-483", "N", "S", "FIJACIÓN METÁLICA {O} (x caja)"),
    ("468-470", "U", "X", "RETÉN POSTIGO BASCULANTE {V}"),
    ("483", INTERNO, "V", "CLAVOS DE COBRE Ø2,5 x 32, 38, 50, 63mm (x kg)"),
    ("488-489", "U", "W", "GRAMPA P/CERCO {V}"),
    ("492", "U", "W", "GRAMPA CAJONERA {V}"),
    ("496-497", "U", "W", "CLAVO CABEZA DE PLOMO Ecotech {V} (x 100u)"),
    ("485", "O", "S", "{P}"),
    ("489-496", INTERNO, "O", "CLAVO DE ACERO 3,3mm x {N} (x 100u)"),
    ("489-496", INTERNO, "P", "CLAVO DE ACERO 2,5mm x {N} (x 100u)"),
    ("489-496", INTERNO, "Q", "CLAVO DE ACERO 3,3mm x {N} (x kg[, {R| x kg|}])"),
    ("489-496", INTERNO, "S", "CLAVO DE ACERO 2,5mm x {N} (x kg)"),
    ("500-504", INTERNO, "O", "CLAVO CABEZA REDONDA CCR {N} (x 100u)"),
    ("500-503", INTERNO, "S", "CLAVO ESCUADRA {R} (x 100u)"),
    # Hojas 15 y 16: tarugos, adhesivos, ganchos y grampas
    ("512-515", "C", "F", "TARUGO ESPYGA {D}u"),
    ("512-515", "H", "K", "TARUGO ESPYGA {I}u"),
    ("519", "B", "E", "TUBO PASA PARED {C} {D}"),
    ("541-542", "B", "E", "SELLADOR DE SILICONAS FORTEX (Transp., Blanco y Negro) {D}"),
    ("543", "B", "E", "SELLADOR DE SILICONAS FORTEX NEUTRO {D}"),
    ("536-538", "H", "J", "COLA PARA POLIESTIRENO EXPANDIDO FORTEX T-15 {I}"),
    ("545-547", "G", "J", "DILUYENTE P/CEMENTO DE CONTACTO FORTEX {H}"),
    ("551-572", "B", "K", "{C} {F} {I} {J} (embalaje {L}u)"),
    ("573-575", "B", "K", "{C} Sellador de Poliuretano {E} {I} {J} (embalaje {L}u)"),
    ("512", "P", "Q", "GANCHO TIPO BASTÓN PARA TECHOS {O} Sin Accesorios (x 100u)"),
    ("512", "R", "S", "GANCHO TIPO BASTÓN PARA TECHOS {O} Completo A (x 100u)"),
    ("512", "T", "U", "GANCHO TIPO BASTÓN PARA TECHOS {O} Completo C (x 100u)"),
    ("512", "V", "W", "GANCHO TIPO BASTÓN PARA TECHOS {O} Completo G (x 100u)"),
    ("513-521", "P", "Q", "GANCHO TIPO BASTÓN PARA TECHOS 1/4 {O} Sin Accesorios (x 100u)"),
    ("513-521", "R", "S", "GANCHO TIPO BASTÓN PARA TECHOS 1/4 {O} Completo A (x 100u)"),
    ("513-521", "T", "U", "GANCHO TIPO BASTÓN PARA TECHOS 1/4 {O} Completo C (x 100u)"),
    ("513-521", "V", "W", "GANCHO TIPO BASTÓN PARA TECHOS 1/4 {O} Completo G (x 100u)"),
    ("524-525", INTERNO, "R", 'ACCESORIO P/GANCHO BASTÓN "A" {O}'),
    ("524-525", INTERNO, "S", 'ACCESORIO P/GANCHO BASTÓN "C" {O}'),
    ("524-525", INTERNO, "T", 'ACCESORIO P/GANCHO BASTÓN "G" {O}'),
    ("526", INTERNO, "R", "ACCESORIO P/GANCHO BASTÓN {O}"),
    ("545-548", "T", "W", "GRAPA PARA LAVATORIO {U}[ ({X})]"),
    ("551-552", "O", "T", "GRAPA PARA CALEFONES {P}"),
    ("551", "V", "X", "GRAPA P/CAÑO PLUVIAL {W}"),
    ("555", "T", "V", "GRAPA PARA CANALETA 1/2 CAÑA {U}"),
    ("558-559", "T", "W", "GRAMPA P/FIJAR COCINAS {U} (x par)"),
    ("562", "T", "W", "GANCHO P/ARTEFACTO DE LUZ {U}"),
    ("555-560", "O", "R", "TORNIQUETA PARA ESTIRAR ALAMBRE {P}"),
    ("564-566", "N", "P", "GANCHO PARA ESTIRAR TEJIDO ROMBOIDAL con Tuerca y Arandela {O}"),
    ("564-566", "Q", "S", "GANCHO PARA ESTIRAR TEJIDO ROMBOIDAL con Tuerca y Arandela {R}"),
    ("564-566", "T", "V", "GANCHO PARA ESTIRAR TEJIDO ROMBOIDAL con Tuerca y Arandela {U}"),
    ("570-577", INTERNO, "P", 'GANCHO P/CAÑO ESTRUCTURAL O PERFIL "C" {O} Sin Accesorios'),
    ("570-577", INTERNO, "Q", 'GANCHO P/CAÑO ESTRUCTURAL O PERFIL "C" {O} Accesorio "A"'),
    ("570-577", INTERNO, "R", 'GANCHO P/CAÑO ESTRUCTURAL O PERFIL "C" {O} Accesorio "C"'),
    ("570-577", INTERNO, "S", 'GANCHO P/CAÑO ESTRUCTURAL O PERFIL "C" {O} Accesorio "G"'),
    ("569-577", "U", "X", "GRAMPA ½ OMEGA P/LUZ {V}"),
    # Hojas 17 y 18: pitones, destornilladores, abrasivos y abrazaderas
    ("585-587", "D", "F", "PITÓN BRONCEADO C/TOPE Abierto {C} ({E})"),
    ("589-591", "D", "F", "PITÓN BRONCEADO C/TOPE Escuadra {C} ({E})"),
    ("593-594", "D", "F", "PITÓN BRONCEADO C/TOPE Cerrado {C} ({E})"),
    ("596-602", "C", "F", "PITÓN GALVANIZADO Abierto {D} ({E}u)"),
    ("604-610", "C", "F", "PITÓN GALVANIZADO Cerrado {D} ({E}u)"),
    ("614-625", "B", "F", "DESTORNILLADOR BIASSONI Punta Plana Cónica Premium {C}"),
    ("626-627", "B", "F", "DESTORNILLADOR BIASSONI {C|DESTOR. |}"),
    ("630-638", "B", "F", "DESTORNILLADOR BIASSONI punta Torx Premium {C}"),
    ("641", "B", "D", "SET DE DESTORNILLADORES PROFESIONALES BIASSONI (x 6u)"),
    ("625-633", "H", "K", "DESTORNILLADOR BIASSONI Punta Phillips Premium {I}"),
    ("635-636", "H", "K", "DESTORNILLADOR BIASSONI Punta Plana Paralela Premium {I}"),
    ("641", "H639", "K", "PANEL DESTORNILLADORES BIASSONI (sin carga) Línea PREMIUM 775x571.5mm {I}"),
    ("586", INTERNO, "K", "LIJA AL AGUA DOBLE A grano 60"),
    ("587", INTERNO, "K", "LIJA AL AGUA DOBLE A granos 80-100-120"),
    ("588", INTERNO, "K", "LIJA AL AGUA DOBLE A granos 150-180-220-240-280-320-360-400-500-600"),
    ("592", INTERNO, "K", "LIJA AL AGUA MICROGRANOS DOBLE A granos 1000-1200-1500"),
    ("596", INTERNO, "K", "PAPEL RUBÍ FLEX DOBLE A E. Grueso, Grueso, Mediano, Fino y Extra Fino (36 a 220)"),
    ("601-605", INTERNO, "K", "{H} DOBLE A"),
    ("609-612", INTERNO, "K", "TELA ESMERIL ABRALOX {H|Tela Abralox |grano }"),
    ("616-622", "H", "K", "DISCO DE FIBRA OX. ALUMINIO FENOBOND {I} grano {J}"),
    ("586-593", "O", "R", "ABRAZADERA PERFECTO Standard Fleje 9mm {P} (x 25u)"),
    ("594-600", "O", "Q", "ABRAZADERA PERFECTO Standard Fleje 9mm {P} (x unidad)"),
    ("587-592", "T", "W", "ABRAZADERA PERFECTO Reforzada Fleje 12mm {U} (x 25u)"),
    ("593-601", "T", "V", "ABRAZADERA PERFECTO Reforzada Fleje 12mm {U} (x unidad)"),
    ("603-610", "O", "R", "ABRAZADERA PERFECTO Tornillo y Tuerca {P} (x 25u)"),
    ("613-615", "O", "R", "ABRAZADERA PERFECTO Mini 7mm {P} (x 25u)"),
    ("618-622", "O", "R", "ABRAZADERA PERFECTO Track {P} (x 10u)"),
    ("625-636", "O", "R", "ABRAZADERA PERFECTO Cierre Rápido {P} (x 25u)"),
    ("607-609", "T", "V", "ABRAZADERA PERFECTO Súper Presión Inoxidable 304 Banda 15mm {U} (x unidad)"),
    ("612-629", "T", "V", "ABRAZADERA PERFECTO Súper Presión Inoxidable 304 Banda 20mm {U} (x unidad)"),
    ("632-642", "T", "V", "ABRAZADERA PERFECTO Súper Presión Inoxidable 304 Banda 24mm {U} (x unidad)"),
    ("638-642", "N", "R", "EXHIBIDOR ABRAZADERAS PERFECTO {O}[ {S}]"),
    # Hojas 19 y 20: mechas Ezeta
    ("649-682", "B", "F", "{C} {E} (embalaje x10u)"),
    ("683-713", "B", "F", "{C} {E} (embalaje x5u)"),
    ("649-663", "H", "L", "{I} {K}"),
    ("665-706", "H", "L", "{I} {K} (embalaje x10u)"),
    ("709-711", "H", "K", "CINCEL Encastre SDS {I}"),
    ("648-651", "N", "Q", "MECHA EZETA 2 PUNTAS P/REMACHES {O|Mecha 2P |} (embalaje x{R})"),
    ("654-664", "N", "Q", "MECHA EZETA PARA MUROS {O|Mecha |}"),
    ("668-713", "N", "Q", "BROCA EZ HAMMER ENCASTRE SDS PLUS {O}"),
    ("648-652", "T", "W", "{U} P/MUROS SERIE LARGA x 200mm"),
    ("654-663", "T", "W", "{U} P/MUROS SERIE LARGA x 400mm"),
    ("665-666", INTERNO, "W", "EXHIBIDOR MECHAS EZETA {S}"),
    ("668-701", "S", "V", "BROCA EZ CABO CÓNICO {T}"),
    ("704,706-712", "S", "U", "MECHA TZN EZ CENTRAR A {T}"),
    ("705", "S", "U", "MECHA TZN EZ CENTRAR A {T}", "1.25"),
    ("704-713", "V", "X", "MECHA TZN EZ CENTRAR B {W}"),
    # Hojas 21 y 22: mechas, cortadores, Evel y soldaduras
    ("720-755", "B", "D", "MECHA TCC INOX Acero con 5% de Cobalto {C}"),
    ("720-754", INTERNO, "G", 'MECHA VÁSTAGO REDUCIDO TRD 1/2" {F}'),
    ("720-746", INTERNO, "K", "MECHA TCL EZ LARGA {J}"),
    ("750-756", "I", "K", "MECHA PERFO EZ VIDRIO {J}"),
    ("758-764", "B", "F", "{C} P/MAMPOSTERÍA Rosca 16mm {E}"),
    ("759-767", "H", "L", "{I} Rosca 22mm {K}"),
    ("767-769", "B", "E", "ADAPTADOR P/COPA c/Mecha Rosca 16mm {C}"),
    ("770-772", "H", "K", "ADAPTADOR P/COPA c/Mecha Rosca 22mm {I}"),
    ("773-778", "B", "D", "BROCA P/PORCELANATO EZETA {C}"),
    ("776-778", "H", "J", "BROCA CHAPA ESCALÓN {I}"),
    ("721-750,753-780", "N", "R", "{O} Encastre Weldon"),
    ("720-738", "T", "X", "CINTA MÉTRICA EVEL {U}"),
    ("740-743", "T", "V", "NIVEL EVEL de Aluminio Anodizado {U}"),
    ("746-751", "T", "V", "SOLDADURA DE BRONCE {U} ({W})"),
    ("753-755", "T", "V", "SOLDADURA DE ALUMINIO {U}[ ({W})]"),
    ("757", "T", "V", "SOLDADURA SÍMIL PLATA {U} ({W})"),
    ("759-760", "T", "V", "FUNDENTE BRONCE/AG/CU {U}"),
    ("764-765", "T", "V", "ESTAÑO en Varillas {U} {W} (x kg)"),
    ("768-770", "T", "V", "ESTAÑO en Blister 1,2mm {U} (10 unidades x 1,5m)"),
    ("772", "T", "W", "ESTAÑO en Carretel x 1kg {U}"),
    ("775-781", "T", "W", "ESTAÑO en Carretel x 1/4kg {U} (x carretel)"),
    # Hojas 23 y 24: tornillos TEL
    ("793-805,807-808", INTERNO, "D", "TORNILLO TEL-HEX Tipo 2 {B} Caja (x {C}u)"),
    ("806", INTERNO, "D", "TORNILLO TEL-HEX Tipo 2 {B|MAX 1500|MAX} Caja (x 1500u)"),
    ("793-806", INTERNO, "F", "TORNILLO TEL-HEX Tipo 2 {B|MAX 1500|MAX} Estuche (x {E}u)"),
    ("794-795", INTERNO, "J", "TORNILLO TEL-HEX Punta Aguja Rosca Madera {H} Caja (x {I}u)"),
    ("794-795", INTERNO, "L", "TORNILLO TEL-HEX Punta Aguja Rosca Madera {H} Estuche (x {K}u)"),
    ("800-803", INTERNO, "J", "TORNILLO TEL-HEX Punta Mecha Rosca Madera {H} Caja (x {I}u)"),
    ("800-803", INTERNO, "L", "TORNILLO TEL-HEX Punta Mecha Rosca Madera {H} Estuche (x {K}u)"),
    ("808-813", INTERNO, "J", "TORNILLO TEL-HEX P17 Rosca Madera Punta Calada Zincado Azul {H} (x {I}u)"),
    ("816-841", INTERNO, "H", "TORNILLO PARKER {C} ({D} x {E}mm) (x {G}u)"),
    ("844-850", INTERNO, "H", "TORNILLO TEL-ALAS {C} ({D} x {E}mm) Caja (x {G}u)"),
    ("844-850", INTERNO, "J", "TORNILLO TEL-ALAS {C} ({D} x {E}mm) Estuche (x {I}u)"),
    ("792-847", INTERNO, "S", "TORNILLO TEL-FIX {O} ({Q}mm) Caja (x {R}u)"),
    ("792-847", INTERNO, "U", "TORNILLO TEL-FIX {O} ({Q}mm) Estuche (x {T}u)"),
    ("792-845", INTERNO, "W", "TORNILLO TEL-FIX {O} ({Q}mm) Mini Estuche (x {V}u)"),
    # Hojas 25 y 26: tornillos, sierras y tirafondos
    ("856-875", INTERNO, "G", "TORNILLO TEL-DRY {C} {D}[ {J}] Caja (x {F|(*) |}u)"),
    ("856-875", INTERNO, "I", "TORNILLO TEL-DRY {C} {D}[ {J}] Mini Estuche (x {H}u)"),
    ("880-889", INTERNO, "E", "TORNILLO TEL-PHIL P/CARPINTERÍA DE ALUMINIO {C} Caja (x {D}u)"),
    ("880-889", INTERNO, "G", "TORNILLO TEL-PHIL P/CARPINTERÍA DE ALUMINIO {C} Mini Estuche (x {F}u)"),
    ("891", INTERNO, "E", "TORNILLO TEL-PHIL PHILLIPS PARA ALUMINIO {C} Caja (x {D}u)"),
    ("891", INTERNO, "G", "TORNILLO TEL-PHIL PHILLIPS PARA ALUMINIO {C} Mini Estuche (x {F}u)"),
    ("880-881", INTERNO, "K", "TORNILLO TEL-PHIL FRESADA PHILLIPS Con Mecha {I} (x {J}u)"),
    ("894-895", INTERNO, "F", "TORNILLO TEL-PHIL PAN FRAMING {C} (x {E}u)"),
    ("885-888", "I", "K", "BOQUILLA MAGNÉTICA {J} (x unidad)"),
    ("894-895", "I", "K", "PUNTA PHILLIPS {J} (x unidad, embalaje x10u)"),
    ("898-912", "C", "E", "SIERRA CIRCULAR c/Dientes de Widia {D}"),
    ("898-912", "H", "J", "SIERRA CIRCULAR c/Dientes de Widia {I}"),
    ("916,918,920,922", "C", "K", "SIN PAR {D} {D>}"),
    ("924-925", "C", "K", "SIN PAR {D}"),
    ("858-873", INTERNO, "P", "TIRAFONDO DE HIERRO Cabeza Hexagonal Zincado 3/16 x {O} Taco 8 (x 100u)"),
    ("858-873", INTERNO, "R", "TIRAFONDO DE HIERRO Cabeza Hexagonal Zincado 1/4 x {O} Taco 10 (x 100u, embalaje {S})"),
    ("858-873", INTERNO, "T", "TIRAFONDO DE HIERRO Cabeza Hexagonal Zincado 5/16 x {O} Taco 12 (x 100u, embalaje {U})"),
    ("858-873", INTERNO, "V", "TIRAFONDO DE HIERRO Cabeza Hexagonal Zincado 3/8 x {O} Taco 14 (x 100u, embalaje {W})"),
    ("878-880", INTERNO, "P", "HOJA DE SIERRA SIN PAR Acero Aleado {O} (embalaje x 10u)"),
    ("878-880", INTERNO, "S", "HOJA DE SIERRA SIN PAR Acero Rápido {R} (embalaje x 10u)"),
    ("878-880", INTERNO, "V", "HOJA DE SIERRA SIN PAR Bimetálica {U} (embalaje x 10u)"),
    ("883-891", "O", "R", "HOJA PARA SERRUCHO MECÁNICO SIN PAR Acero Rápido {P}"),
    ("882", "T", "W", "{U} SIN PAR", "JUNIOR"),
    ("884-891", "T", "W", "HOJA PARA SERRUCHO MECÁNICO SIN PAR Acero Rápido {U}"),
    ("893-900", "O", "R", "HOJA P/SIERRA CALADORA SIN PAR Encastre Universal {P} {Q} (blister x 5u)"),
    ("893-896", "T", "W", "HOJA P/SIERRA CALADORA SIN PAR Encastre Universal {U} {V} (blister x 5u)"),
    ("899-900", "T", "W", "ARCO DE SIERRA SIN PAR {U}"),
    ("901", "T", "W", "{U}"),
    ("904-922", "O", "Q", "SIERRA COPA SIN PAR Bimetálica {P}"),
    ("904-922", "R", "T", "SIERRA COPA SIN PAR Bimetálica {S}"),
    ("904-922", "U", "W", "SIERRA COPA SIN PAR Bimetálica {V}"),
    # Hojas 27 y 28: Biassoni
    ("934-946", "B", "E", "MECHA P/MADERA DURA BIASSONI Taladro Manual Serie Corta 225mm {D} (x unidad, embalaje {F}u)"),
    ("949-964", "B", "E", "MECHA P/MADERA DURA BIASSONI Taladro Manual Serie Larga 285mm {D} (x unidad, embalaje {F}u)"),
    ("934-938", "H", "K", "MECHA P/MADERA DURA BIASSONI Taladro Eléctrico {I} 225mm (x unidad, embalaje {L}u)"),
    ("941-946", "H", "K", "MECHA P/MADERA DURA BIASSONI Taladro Eléctrico {I} 285mm (x unidad, embalaje {L}u)"),
    ("949-951", "H", "K", "MECHA P/MADERA DURA BIASSONI Taladro Eléctrico {I} 345mm (x unidad, embalaje {L}u)"),
    ("954-956", "H", "K", "MECHA P/MADERA DURA BIASSONI Taladro Eléctrico {I} 390mm (x unidad, embalaje {L}u)"),
    ("959-966", "H", "K", "MECHA TRES PUNTAS BIASSONI {I} (x unidad, embalaje {L}u)"),
    ("972-981", "B", "E", "MECHA P/MADERA BLANDA BIASSONI Taladro Eléctrico {C} 200mm (x unidad, embalaje {F}u)"),
    ("984-993", "B", "E", "MECHA P/MADERA BLANDA BIASSONI Taladro Eléctrico {C} 280mm (x unidad, embalaje {F}u)"),
    ("969-983", "H", "K", "MECHA PLANA P/MADERA BIASSONI {I} {J} (x unidad, embalaje {L}u)"),
    ("986-997", "H", "K", "BARRENO BIASSONI {I}"),
    ("996-997", "B", "F", "TALADRO DE PECHO BIASSONI {C}"),
    ("1001-1002", "H", "K", "SET DE BOCALLAVES PROFESIONALES BIASSONI {I}"),
    ("1002", "B", "E", "PANEL EXHIBIDOR HERRAMIENTAS HOGAR BIASSONI {C}"),
    ("932-957", "N", "R", "PALA FORJADA BIASSONI {O}"),
    ("932-943", "T", "X", "PALA ESTAMPADA BIASSONI {U}"),
    ("945-951", "T", "X", "AZADA FORJADA TIPO MENDOCINA BIASSONI {U} {W}"),
    ("954-981", "T", "X", "BIASSONI PODA Y COSECHA {U}"),
    ("983-986", "T", "X", "SERRUCHO PODA BIASSONI {U}"),
    ("960-963", "O", "R", "TENAZA CARPINTERO BIASSONI {P}"),
    ("967-970", "O", "R", "TENAZA ARMADOR BIASSONI Corte Entero y Medio Corte Baño P.V.C. {P}"),
    ("974-977", "O", "R", "TENAZA ARMADOR BIASSONI Corte Entero y Medio Corte Modelo A3 Baño PVC {P}"),
    ("980-986", "O", "R", "TIJERA HOJALATERO BIASSONI {P}"),
    ("989-997", "O", "R", "CORTA FRÍO BIASSONI {P}"),
    ("1000-1002", "O", "R", "PUNTA BIASSONI {P}"),
    ("989-992", "T", "W", "MAZA FORJADA CON CABO BIASSONI {U}"),
    ("995-996", "T", "W", "TIJERA CORTA ALAMBRE BIASSONI {U}"),
    ("999-1002", "T", "W", "GRINFA FORJADA BIASSONI {U}"),
    # Hojas 29 y 30: Biassoni, Huala, válvulas y cuchillos
    ("1009-1014", "C", "F", "CUCHARA DE ALBAÑIL BIASSONI {D}"),
    ("1016-1019", "C", "F", "DESENCOFRADOR BIASSONI {D}"),
    ("1021-1026", "C", "F", "HACHA BIASSONI {D}"),
    ("1028-1030", "C", "F", "{D} BIASSONI Rectif. Mango plástico"),
    ("1032-1037", "C", "F", "HORQUILLA BIASSONI {D}"),
    ("1040-1046", "C", "F", "ESPÁTULA PINTOR LAMINADA C/PLÁSTICO BIASSONI {D}"),
    ("1049-1051,1054-1057,1064-1065,1068-1071", "C", "F", "{D} BIASSONI"),
    ("1060-1061", "C", "F", "ALICATE BIASSONI {D}"),
    ("1074", "C", "F", "PINZA REGULABLE O PICO DE LORO BIASSONI {D}"),
    ("1077-1078", "C", "F", "PINZA DE PRESIÓN BIASSONI {D}"),
    ("1009-1016", "H", "K", "CHAIRA AFILADOR BIASSONI {I}"),
    ("1019-1021", "H", "K", "LLAVE CALIFORNIA BIASSONI {I}"),
    ("1025-1029", "H", "K", "PICO SIN CABO BIASSONI {I}"),
    ("1032-1036", "H", "K", "PICO CON CABO BIASSONI {I}"),
    ("1039-1042", "H", "K", "SERRUCHO CARPINTERO BIASSONI {I}"),
    ("1045-1046", "H", "K", "SERRUCHO CARPINTERO COSTILLA BIASSONI {I}"),
    ("1049", "H", "K", "MARTILLO GALPONERO BIASSONI {I}"),
    ("1053-1064", "H", "K", "CADENA PATENTE DERECHA PULIDA {I}[ {L}] (x kg, {J}, caja x 12,50kg)"),
    ("1068-1070", "H", "K", "PIEDRA DE AFILAR {I}"),
    ("1073-1074", "H", "K", "BALINES APOLO {I} (10x100u)"),
    ("1076", "H", "K", "BALINES APOLO MONSTER {I} ({J})"),
    ("1009-1010", "N", "Q", "CORTA ALAMBRES HUALA {O}"),
    ("1014-1018", "N", "Q", "CORTA PERNOS HUALA {O} corte {P}"),
    ("1022-1024", "N", "P", "VIRUTA DE ACERO {O} x 250g (paquete x 10u)"),
    ("1028-1036", "O", "R", "{P}"),
    ("1043-1045", "N", "Q", "BARRAL P/CORTINA DE BAÑO Extensible {O} {P}"),
    ("1047-1054", "N", "Q", "BARRAL P/CORTINA DE BAÑO Curvo {O} {P}"),
    ("1056-1057", "N", "Q", "SOPORTE P/BARRAL CURVO {P} (x par)"),
    ("1062-1068", "N", "R", "CUCHILLO BOKER ARBOLITO {O}"),
    ("1074-1078", "O", "P", "TANZA NYTANIL SÚPER CONTROL {N} ({Q})"),
    ("1074-1078", "R", "S", "TANZA PARA PESCA GRILON SÚPER CONTROL {N} ({T})"),
    ("1011-1018", "S", "W", "{T} FORJA MAZZUCA {V}"),
    ("1020,1022", "S", "W", "{T} FORJA MAZZUCA"),
    ("1024", "S", "W", "{T}"),
    ("1027-1030", "T", "W", "{U}"),
    ("1033-1036", "T", "W", "{U}"),
    ("1039-1040", "T", "W", "CANILLA POLIPROPILENO {U}"),
    ("1043-1045", "T", "W", "VÁLVULA ESFÉRICA BICAPA {U}"),
    ("1049-1057", "S", "U", "VAINA DE CUERO Cocida a mano {T}"),
    ("1049-1057", "V", "W", "VAINA DE CUERO Natural {T}"),
    ("1058-1059", "S", "V", "VAINA DE CUERO {T}"),
    ("1063-1066", "T", "W", "CUCHILLO BOKER ARBOLITO FRIGORÍFICO Cabo Polipropileno Blanco {U| Cabo PPL|}"),
    # Hojas 31 y 32: pinturas, El Símbolo, hilos y tejidos
    ("1085-1090", "C", "E", "PLOMADA {D}"),
    ("1085-1088", "G", "J", "PASADOR C/PORTACANDADO REF. ZINC. {H}"),
    ("1091", "H", "K", "CINTA PLÁSTICA {I} (x mt)"),
    ("1094-1120", "C", "F", "ESMALTE SINTÉTICO EN AEROSOL KUWAIT 240cc {D}"),
    ("1123-1133", "C", "F", "ESMALTE SINTÉTICO EN AEROSOL KUWAIT 440cc {D}"),
    ("1134", "C", "F", "ESMALTE EN AEROSOL KUWAIT {D}"),
    ("1135-1136", "C", "F", "ESMALTE EN AEROSOL KUWAIT 440cc {D}"),
    ("1138-1139", "C", "F", "AEROSOL KUWAIT {D}"),
    ("1140", "C", "F", "KUWAIT {D}"),
    ("1096", "H", "J", "GRAFITO PARA LLANTAS KUWAIT"),
    ("1099-1100", "H", "J", "BARNIZ EN AEROSOL KUWAIT {I}"),
    ("1103-1107", "H", "J", "ESMALTE EN AEROSOL KUWAIT Flúor {I}"),
    ("1109-1110", "H", "K", "ANTIÓXIDO EN AEROSOL KUWAIT {I}"),
    ("1112-1113", "H", "K", "CONVERTIDOR DE ÓXIDO EN AEROSOL KUWAIT {I}"),
    ("1116", "H", "K", "REMOVEDOR DE PARTÍCULAS DE POLVO KUWAIT {I} {J}"),
    ("1119-1120", "H", "J", "ESMALTE EN AEROSOL KUWAIT Alta Temperatura 240cc {I}"),
    ("1123-1126", "H", "J", "ESMALTE METALIZADO EN AEROSOL KUWAIT {I}"),
    ("1129", "H", "K", "INFLA Y SELLA NEUMÁTICOS KUWAIT {I}"),
    ("1132-1138", "H", "K", "TANZA ALBAÑIL PETER Natural {I} ({J})"),
    ("1140-1141", "H", "K", "PITÓN HAMACA {I} {L} (x 6u)"),
    ("1145-1146", "H", "K", "PITÓN HAMACA {I} {L} (x 10u)"),
    ("1151-1152", "H", "K", "PINCELETA {I}"),
    ("1145-1148", "C", "F", "TEJIDO HEXAGONAL Alambre N°23 malla {D} alto {E}m (x mt, rollo 30m)"),
    ("1150-1152", "C", "F", "TEJIDO HEXAGONAL Alambre N°22 malla {D} alto {E}m (x mt, rollo 30m)"),
    ("1086-1089", "O", "R", "CUCHARA ALBAÑIL PULIDA EL SIMBOLO {P}"),
    ("1092-1095", "O", "R", "CUCHARA ALBAÑIL PINTADA EL SIMBOLO {P}"),
    ("1098-1101", "O", "R", "LLANA DENTADA EL SIMBOLO {P}"),
    ("1103-1104", "O", "R", "LLANA EL SIMBOLO {P}[ {Q}]"),
    ("1107-1109", "O", "R", "BARRETA DE ACERO EL SIMBOLO {P}"),
    ("1113-1115", "O", "R", "ESCUADRA ALBAÑIL EL SIMBOLO {P|xm|cm}"),
    ("1118-1122", "O", "R", "RASTRILLO CON RIENDA EL SIMBOLO {P}"),
    ("1126", "O", "R", "MARTILLO EL SIMBOLO {P}"),
    ("1129-1130", "O", "R", "{P} SANTORO"),
    ("1133-1134", "N", "R", "CUTTER {O} (x unidad)"),
    ("1135", "N", "R", "CUTTER {O}"),
    ("1138-1141", "N", "R", "HILO ENCERADO NATURAL {O} {Q} (x bobina)"),
    ("1145-1146", "O", "R", "HILO ENCERADO COLOR MARRÓN O NEGRO {P} (x bobina)"),
    ("1086-1089", "T", "W", "ESCARDILLO EL SIMBOLO {U}"),
    ("1091", "T", "W", "{U} EL SIMBOLO"),
    ("1094-1096", "T", "W", "CORTA FRÍO HEXAGONAL EL SIMBOLO {U}"),
    ("1099-1101", "T", "W", "PUNTA REDONDA EL SIMBOLO {U}"),
    ("1104,1106", "T", "W", "AZADA MENDOCINA EL SIMBOLO {U} {V}"),
    ("1109-1110", "T", "W", "AZADA EL SIMBOLO {U}"),
    ("1113", "T", "W", "PALA EL SIMBOLO {U}"),
    ("1116-1117", "T", "W", "HORQUILLA GARABATO EL SIMBOLO {U}[ {V}]"),
    ("1123-1124", "T", "W", "REGLA ALISADO ALBAÑILERÍA {V} {U}"),
    ("1126-1127", "T", "W", "{U} ({X})"),
    ("1128-1129", "T", "W", "Hilo {U} (x kg)"),
    ("1132", "U", "X", "RAFIA NEGRA {V} (x kg)"),
    ("1135-1137", "U", "X", "HILO POLIPROPILENO {V} (x kg)"),
    ("1141", "T", "W", "HILO PABILO DE ALGODÓN {U} (x kg)"),
    ("1144", "T", "W", "LÁPIZ DE CARPINTERO ECONÓMICO {U}"),
    ("1147", "T", "W", "RUEDA CARRETILLA {U}"),
    # Hojas 33 y 34: Tyrolit
    ("1160", "B", "G", "TYROLIT SECUR EXTRA Disco de Corte Recto {C} {E}"),
    ("1162-1163", "B", "G", "TYROLIT SECUR EXTRA Disco de Corte Centro Deprimido (Ac. Inox.) {C} {E}"),
    ("1165-1169", "B", "G", "TYROLIT SECUR EXTRA Disco de Corte Aceros, Fundición e Inoxidables NO contaminante {C} {E}"),
    ("1171-1180", "B", "G", "TYROLIT SECUR EXTRA Disco de Corte p/Máquinas Fijas de más de 2HP {C} {E}"),
    ("1182-1186", "B", "G", "TYROLIT SECUR EXTRA Disco de Corte p/Sensitiva de hasta 2HP {C} {E}"),
    ("1188", "B", "G", "TYROLIT SECUR EXTRA Disco de Corte p/Sensitiva de más de 3HP {C} {E}"),
    ("1190", "B", "G", "TYROLIT SECUR EXTRA Disco de Corte p/Máquina a Explosión {C} {E}"),
    ("1192-1193", "B", "G", "TYROLIT SECUR EXTRA Disco de Corte p/materiales NO metálicos {C} {E}"),
    ("1195-1199", "B", "G", "TYROLIT SECUR EXTRA Disco de Desbaste p/Ac. Inox. NO contaminante {C} {E}"),
    ("1201", "B", "G", "TYROLIT SECUR EXTRA Disco de Desbaste p/materiales NO metálicos {C} {E}"),
    ("1203", "B", "G", "TYROLIT RAPID Disco Centro Deprimido {C} {E}"),
    ("1206-1209", "B", "G", "TYROLIT XPERT TOOLS Disco de Desbaste {C} {E}"),
    ("1211-1214", "B", "G", "TYROLIT XPERT TOOLS Disco de Corte Recto {C} {E}"),
    ("1216-1218", "B", "G", "TYROLIT XPERT TOOLS Disco de Corte Centro Deprimido {C} {E}"),
    ("1221-1223", "B", "G", "TYROLIT XPERT TOOLS Disco de Corte p/Sensitiva {C} {E}"),
    ("1160-1163", "I", "L", 'TYROLIT Disco Diamantado Standard 4"½ 115mm {J}'),
    ("1165-1168", "I", "L", 'TYROLIT Disco Diamantado Standard 7" 180mm {J}'),
    ("1170-1171", "I", "L", 'TYROLIT Disco Diamantado Standard 9" 230mm {J}'),
    ("1173-1174", "I", "L", 'TYROLIT Disco Diamantado Standard 10" 254mm {J}'),
    ("1176-1177", "I", "L", 'TYROLIT Disco Diamantado Standard 12" 300mm {J}'),
    ("1183-1186", "I", "L", 'TYROLIT Disco Diamantado BASIC 4"½ 115mm {J}'),
    ("1188-1191", "I", "L", 'TYROLIT Disco Diamantado BASIC 7" 180mm {J}'),
    ("1193-1194", "I", "L", 'TYROLIT Disco Diamantado BASIC 9" 230mm {J}'),
    ("1196-1204", "I", "L", "TYROLIT Disco Diamantado Premium {J}"),
    ("1209-1211", "I", "L", "TYROLIT BASIC ECO Disco de Corte Recto Fino {J}"),
    ("1213-1214", "I", "L", "TYROLIT BASIC ECO Disco de Desbaste (T27) {J}"),
    ("1219-1222", "I", "L", "TYROLIT Disco de Fibra {J} {K}"),
    ("1223", "I", "L", "TYROLIT Disco de Fibra {J}"),
    ("1159-1175", "N", "S", "TYROLIT Rueda Recta Ox. Al. GRIS {O} {P} {R}"),
    ("1178-1179", "N", "S", "TYROLIT Rueda Recta Ox. Al. BLANCO {O} {P} {R}"),
    ("1182-1188", "N", "S", "TYROLIT Rueda Recta Carburo de Silicio VERDE {O} {P} {R}"),
    ("1191-1195", "N", "S", "TYROLIT Rueda con Chanfle {O} {P} {R}"),
    ("1198", "N", "S", "TYROLIT Copa Recta Ox. Al. BLANCO {O} {P} {R}"),
    ("1201", "N", "S", "TYROLIT Chaira sin Mango {O} {P} {R}"),
    ("1204", "N", "S", "TYROLIT Pan Marmolero {O} {P} {R}"),
    ("1207", "N", "S", "TYROLIT Pan Doble Faz {O} {P} {R}"),
    ("1162-1163", "U", "X", "TYROLIT Copa Diamantada STANDARD SIMPLE {V}"),
    ("1166-1167", "U", "X", "TYROLIT Copa Diamantada STANDARD DOBLE {V}"),
    ("1170-1171", "U", "X", "TYROLIT Copa Diamantada STANDARD TURBO Granitos y Mármoles {V}"),
    ("1178-1179", "U", "W", "TYROLIT Disco p/Limpieza PREMIUM Carburo de Silicio {V}"),
    ("1212-1216", "N", "P", 'TYROLIT Disco Flap Nylon-Carburo de Silicio 4"½ {O}'),
    ("1212-1216", "R", "T", 'TYROLIT Disco Flap Nylon-Carburo de Silicio 7" {S}'),
    ("1219-1222", "N", "P", 'TYROLIT Disco Flap Nylon-Circonio 4"½ {O}'),
    ("1219-1222", "R", "T", 'TYROLIT Disco Flap Nylon-Circonio 7" {S}'),
    ("1212-1215", "V", "X", 'TYROLIT Disco Flap BASIC Plano Óxido Aluminio 4"½ {W}'),
]  # fmt: skip

# Tablas acostadas: (columnas, fila del código, fila del precio, descripción)
C = [
    ("C-H", 398, 400, "TECALAN (Pa 11) LISO NATURAL {#399} (x mt, rollo 100m)"),
    ("I-L", 398, 400, "TECALAN (Pa 11) LISO NATURAL {#399} (x mt, rollo 50m)"),
    ("E-L", 403, 404, "TECALAN ESPIRALADO {#399} tramos de 2,00m (x mt)"),
    ("C-H", 409, 411, "TECALAN (Poliámida 11) LISO NATURAL {#410} (x mt, rollo 100m)"),
    ("I-L", 409, 411, "TECALAN (Poliámida 11) LISO NATURAL {#410} (x mt, rollo 50m)"),
    ("C-H", 414, 417, "GRILON (Poliámida 6) LISO NATURAL {#416} (x mt, rollo 100m)"),
    ("I-K", 414, 417, "GRILON (Poliámida 6) LISO NATURAL {#416} (x mt, rollo 50m)"),
    ("C-H", 415, 417, "GRILON (Poliámida 6) LISO NEGRO {#416} (x mt, rollo 100m)"),
    ("I-J", 415, 417, "GRILON (Poliámida 6) LISO NEGRO {#416} (x mt, rollo 50m)"),
    ("C-H", 420, 423, "GRILON (Poliámida 6) LISO NATURAL {#422} (x mt, rollo 100m)"),
    ("I-L", 420, 423, "GRILON (Poliámida 6) LISO NATURAL {#422} (x mt, rollo 50m)"),
    ("C-H", 421, 423, "GRILON (Poliámida 6) LISO NEGRO {#422} (x mt, rollo 100m)"),
    ("I-L", 421, 423, "GRILON (Poliámida 6) LISO NEGRO {#422} (x mt, rollo 50m)"),
    ("E-I", 425, 428, "NIT-POL PU {#426} diám. interior {#427} (x mt, rollo 100m)"),
    ("U-W", INTERNO, 474, "GRAMPA PARA CABLES {#473} ({#475})"),
    ("U-W", INTERNO, 479, "GRAMPA PARA COAXIL {#478} ({#480})"),
    ("B,D,E,G-J", 524, 527, "COLA SINTÉTICA FORTEX A-20 {#525}[ (embalaje {#526})]"),
    ("C,F", 524, 527, "COLA SINTÉTICA FORTEX A-20 {#525} C/Pico[ (embalaje {#526})]"),
    ("B-H", 530, 533, "CEMENTO DE CONTACTO FORTEX 101 {#531}[ (embalaje {#532})]"),
    ("B-F", 536, 538, "CEMENTO DE CONTACTO FORTEX SIN TOLUENO {#537}"),
    ("G-I", INTERNO, 542, "COLA SINTÉTICA FORTEX X-36 {#541}"),
    ("O-Q", 529, 532, "GRAMPA OMEGA P/CAÑO GALVANIZADO {#530} (x 50u)"),
    ("R-X", 529, 532, "GRAMPA OMEGA P/CAÑO GALVANIZADO {#530} (x unidad)"),
    ("O-W", 535, 537, "GRAMPA OMEGA P/CAÑO GALVANIZADO c/Tornillo {#536}"),
    ("O-V", 540, 542, "GRAMPA OMEGA P/CAÑO DE PVC {#541}"),
    ("O-Q", 545, 548, "GRAMPA ½ OMEGA {#546} (x 50u)"),
]  # fmt: skip

CODIGO = re.compile(r"\d[\w./-]*")


def expandir(texto, convertir=int):
    for parte in texto.split(","):
        desde, _, hasta = parte.partition("-")
        yield from range(convertir(desde), convertir(hasta or desde) + 1)


def mostrar(celda):
    valor = celda.value
    if valor is None:
        return ""
    if isinstance(valor, (int, float)):
        if "%" in celda.number_format:
            return f"{valor:.0%}"
        con_decimales = "0.00" in celda.number_format and not (valor >= 10 and valor == int(valor))
        return (f"{valor:.2f}" if con_decimales else f"{valor:g}").replace(".", ",")
    texto = re.sub(r"\s+", " ", str(valor)).strip()
    # “8 x 11/2"” es 1 1/2: la columna en milímetros de la lista lo confirma
    return re.sub(r'\b1([13]/[24])(?=")', r"1 \1", re.sub(r"(?<=\d-) (?=\d)", "", texto))


class Lector:
    def __init__(self, hoja):
        self.hoja, self.leidas, self.productos, self.avisos = hoja, set(), [], []

    def celda(self, columna, fila):
        self.leidas.add((fila, columna))
        return self.hoja.cell(fila, columna)

    def describir(self, plantilla, fila, columna):
        vacios = []

        def valor(token):
            nombre, *cambio = token[1].split("|")
            if nombre[0] == "#":
                celda = self.celda(columna, int(nombre[1:]))
            else:
                letras, numero, modo = re.fullmatch(r"([A-Z]+)(\d*)([>~-]?)", nombre).groups()
                celda = self.celda(column_index_from_string(letras), int(numero or fila) + (modo == ">"))
            texto = mostrar(celda)
            if nombre.endswith("~"):
                texto = re.sub(r"^\((.*)\)$", r"\1", texto).strip()
            if nombre.endswith("-"):
                texto = re.sub(r"\s*\(.*?\)", "", texto)
            if cambio:
                texto = texto.replace(cambio[0], cambio[1])
            vacios.append(not texto)
            return texto

        def opcional(grupo):
            vacios.clear()
            texto = re.sub(r"\{(.+?)\}", valor, grupo[1])
            return "" if any(vacios) else texto

        texto = re.sub(r"\[(.+?)\]", opcional, plantilla)
        texto = re.sub(r"\s+", " ", re.sub(r"\{(.+?)\}", valor, texto)).strip()
        return re.sub(r"\b(\w{4,}) \1\b", r"\1", texto, flags=re.IGNORECASE)

    def agregar(self, codigo, precio, plantilla, etiqueta=""):
        """`codigo`: (columna, fila), un texto fijo o None. `precio`: (columna, fila)"""
        columna, fila = precio
        valor = self.celda(*precio).value
        numero = isinstance(valor, (int, float)) and valor > 0
        if isinstance(codigo, tuple):
            texto = re.sub(r"\s", "", str(self.celda(*codigo).value or "")).replace("\xad", "-")
            if not texto:
                if numero:
                    raise SystemExit(f"Precio sin código en {get_column_letter(columna)}{fila}: revisar BLOQUES")
                return
            if not CODIGO.fullmatch(texto):
                raise SystemExit(f"“{texto}” no es un código, fila {fila}: revisar BLOQUES")
        else:
            texto = codigo
            if not numero:
                return
        descripcion = self.describir(plantilla, fila, columna)
        esencial = re.sub(r"[^A-Z0-9ÁÉÍÓÚÑØ¼½¾/,.]+", " ", descripcion.upper()).strip()
        self.productos.append(
            {
                "codigo": texto or f"DH-GRA-{zlib.crc32(esencial.encode()) % 10**7:07d}",
                "interno": texto is None,
                "descripcion": descripcion,
                "precio": round(valor, 2) if numero else None,
                "celda": f"{get_column_letter(columna)}{fila}",
                "etiqueta": etiqueta,
            }
        )

    def leer(self):
        for filas, codigo, precio, plantilla, *etiqueta in F:
            for fila in expandir(filas):
                origen = codigo
                if codigo and codigo[0] == "=":
                    origen = codigo[1:]
                elif codigo:
                    letras, numero = re.fullmatch(r"([A-Z]+)(\d*)", codigo).groups()
                    origen = (column_index_from_string(letras), int(numero or fila))
                self.agregar(origen, (column_index_from_string(precio), fila), plantilla, *etiqueta)
        for columnas, codigo, precio, plantilla in C:
            for columna in expandir(columnas, column_index_from_string):
                self.agregar(codigo and (columna, codigo), (columna, precio), plantilla)

    def sin_leer(self):
        """Celdas que parecen un código o un precio y ningún bloque usó"""
        for fila in self.hoja.iter_rows():
            for celda in fila:
                valor = celda.value
                parece = isinstance(valor, (int, float)) and valor > 0 or (
                    isinstance(valor, str) and re.fullmatch(r"\s*\d{1,3}-\s?\d[\d/]{1,8}\s*", valor)
                )
                if parece and (celda.row, celda.column) not in self.leidas:
                    yield f"{celda.coordinate}={valor}"


def distinguir(productos):
    """Un código por producto. Si GRAIS usa el mismo en productos distintos, uno lleva un agregado"""
    grupos, avisos, unicos = defaultdict(list), [], []
    for p in productos:
        grupos[p["codigo"]].append(p)
    for codigo, grupo in grupos.items():
        if len({p["precio"] for p in grupo}) == 1 and not any(p["etiqueta"] for p in grupo):
            unicos.append(grupo[0])
            if len(grupo) > 1:
                avisos.append(f"Repetido con el mismo precio, queda uno: {codigo} " + " / ".join(p["descripcion"] for p in grupo))
            continue
        original = next((p for p in grupo if not p["etiqueta"]), grupo[0])
        usados = {codigo}
        for n, p in enumerate(grupo, 1):
            if p is not original:
                nuevo = f"{codigo}-{p['etiqueta'] or n}"
                p["codigo"] = nuevo if nuevo not in usados else f"{nuevo}-{n}"
                usados.add(p["codigo"])
            unicos.append(p)
        if len(grupo) > 1 and not {"KG", "ZINC", "CUAD"} & {p["etiqueta"] for p in grupo}:
            avisos.append("Código usado en productos distintos: " + " / ".join(f"{p['codigo']} {p['descripcion']} ${p['precio']}" for p in grupo))
    return unicos, avisos


def main():
    opciones = argparse.ArgumentParser(description="Normaliza la lista general de GRAIS")
    opciones.add_argument("lista")
    opciones.add_argument("--salida", default=".")
    args = opciones.parse_args()

    lector = Lector(openpyxl.load_workbook(args.lista, data_only=True).worksheets[0])
    lector.leer()
    productos, avisos = distinguir(lector.productos)
    if len({p["codigo"] for p in productos}) < len(productos):
        raise SystemExit("Quedaron códigos repetidos")

    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "GRAIS"
    hoja.append(["Código", "Descripción", "Precio de lista"])
    for p in productos:
        hoja.append([p["codigo"], p["descripcion"], p["precio"]])
    for celda in hoja[1]:
        celda.font = Font(bold=True)
    for codigo, _, precio in hoja.iter_rows(min_row=2):
        codigo.number_format, precio.number_format = "@", "#,##0.00"
    for columna, ancho in zip("ABC", (18, 100, 18)):
        hoja.column_dimensions[columna].width = ancho
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    libro.save(salida / "GRAIS_normalizado.xlsx")

    print(f"{len(productos)} productos, {sum(p['interno'] for p in productos)} con código interno")
    print("Sin precio:", ", ".join(f"{p['codigo']} {p['descripcion']}" for p in productos if p["precio"] is None))
    print("\n".join(avisos))
    print("Celdas sin leer:", " | ".join(lector.sin_leer()))


if __name__ == "__main__":
    main()
