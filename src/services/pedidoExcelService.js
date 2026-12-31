import { strToU8, zipSync } from "fflate";

export const TIPO_EXCEL = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const RELS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const PAQUETE = "http://schemas.openxmlformats.org/package/2006";
const TIPOS = "application/vnd.openxmlformats-officedocument.spreadsheetml";

// Posición de cada estilo en <cellXfs>
const ESTILO = { ROTULO: 1, DATO: 2, FECHA: 3, TITULO: 4, CANTIDAD: 5, TEXTO: 6, PRECIO: 7 };

const FUENTE = (extra) => `<font>${extra}<name val="Calibri"/><family val="2"/></font>`;
const BORDE = ["left", "right", "top", "bottom"]
    .map((lado) => `<${lado} style="thin"><color rgb="FFD8DEE6"/></${lado}>`)
    .join("");
/** numFmtId 49 = texto: Excel no convierte "0123", "7/16" ni "1/2" */
const formato = (numero, fuente, relleno, borde, alineacion) =>
    `<xf numFmtId="${numero}" fontId="${fuente}" fillId="${relleno}" borderId="${borde}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment ${alineacion}/></xf>`;

const ESTILOS = `${XML}<styleSheet xmlns="${MAIN}"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="&quot;$&quot;\\ #,##0.00"/></numFmts><fonts count="4">${FUENTE(
    '<sz val="11"/>'
)}${FUENTE('<sz val="11"/><color rgb="FF4B5870"/>')}${FUENTE('<b/><sz val="12"/><color rgb="FF000945"/>')}${FUENTE(
    '<b/><sz val="11"/><color rgb="FFFFFFFF"/>'
)}</fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF000945"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${BORDE}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${formato(
    49, 1, 0, 0, 'vertical="top"'
)}${formato(49, 2, 0, 0, 'vertical="top" wrapText="1"')}${formato(164, 2, 0, 0, 'horizontal="left" vertical="top"')}${formato(
    49, 3, 2, 1, 'horizontal="center" vertical="center"'
)}${formato(0, 0, 0, 1, 'horizontal="center" vertical="top"')}${formato(
    49, 0, 0, 1, 'horizontal="left" vertical="top" wrapText="1"'
)}${formato(165, 0, 0, 1, 'horizontal="right" vertical="top"')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

const escapar = (texto) =>
    String(texto)
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

/** "2026-12-29" → 46385, el número de día que usa Excel */
const diaDeExcel = (iso) => Date.parse(`${iso}T00:00:00Z`) / 86400000 + 25569;

/**
 * Planilla de un pedido con las columnas de siempre: Cant., Detalle, Medida y Código.
 * Códigos y medidas van como texto.
 * @param {object} pedido lo que devuelve `prepararPedido`
 * @returns {Uint8Array}
 */
export function crearExcelPedido({ proveedor, fecha, despacho, conPrecios, items }) {
    const textos = new Map();
    const celda = (columna, fila, valor, estilo) => {
        const inicio = `<c r="${columna}${fila}" s="${estilo}"`;
        if (valor === "" || valor === null) return `${inicio}/>`;
        if (typeof valor === "number") return `${inicio}><v>${valor}</v></c>`;
        if (!textos.has(valor)) textos.set(valor, textos.size);
        return `${inicio} t="s"><v>${textos.get(valor)}</v></c>`;
    };
    const filas = [];
    const agregarFila = (celdas, atributos = "") => {
        const n = filas.length + 1;
        filas.push(
            `<row r="${n}"${atributos}>${celdas.map(([valor, estilo], i) => celda("ABCDEF"[i], n, valor, estilo)).join("")}</row>`
        );
    };

    agregarFila([
        ["Señores", ESTILO.ROTULO],
        [proveedor, ESTILO.DATO],
        ["Fecha", ESTILO.ROTULO],
        [diaDeExcel(fecha), ESTILO.FECHA],
    ]);
    agregarFila([
        ["Solicita", ESTILO.ROTULO],
        ["DH Ferretería Industrial", ESTILO.DATO],
        ["Despacha por", ESTILO.ROTULO],
        [despacho, ESTILO.DATO],
    ]);
    agregarFila([]);
    const conBase = items.some(({ precioPor }) => precioPor); // algún precio es por caja, por kg...
    const titulos = [
        "Cant.",
        "Detalle",
        "Medida",
        "Código",
        ...(conPrecios ? ["Precio de lista"] : []),
        ...(conBase ? ["Precio por"] : []),
    ];
    agregarFila(titulos.map((titulo) => [titulo, ESTILO.TITULO]), ' ht="20" customHeight="1"');
    const filaTitulos = filas.length;
    items.forEach(({ cantidad, unidad, cantidadNumero, detalle, medida, codigo, precioNumero, precioPor }) =>
        agregarFila([
            [unidad ? cantidad : cantidadNumero, ESTILO.CANTIDAD],
            [detalle, ESTILO.TEXTO],
            [medida, ESTILO.TEXTO],
            [codigo, ESTILO.TEXTO],
            ...(conPrecios ? [[precioNumero, ESTILO.PRECIO]] : []),
            ...(conBase ? [[precioPor, ESTILO.TEXTO]] : []),
        ])
    );

    const conModalidad = items.filter(({ unidad }) => unidad).map(({ cantidad }) => cantidad.length + 2);
    const anchos = [Math.min(34, Math.max(12, ...conModalidad)), 48, 28, 20, ...(conPrecios ? [17] : []), ...(conBase ? [14] : [])];
    const ultima = "ABCDEF"[anchos.length - 1];
    const hoja = `${XML}<worksheet xmlns="${MAIN}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${ultima}${
        filas.length
    }"/><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="${filaTitulos}" topLeftCell="A${
        filaTitulos + 1
    }" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${anchos
        .map((ancho, i) => `<col min="${i + 1}" max="${i + 1}" width="${ancho}" customWidth="1"/>`)
        .join("")}</cols><sheetData>${filas.join(
        ""
    )}</sheetData><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;RPágina &amp;P de &amp;N</oddFooter></headerFooter></worksheet>`;

    const relacion = (id, tipo, destino) => `<Relationship Id="rId${id}" Type="${RELS}/${tipo}" Target="${destino}"/>`;
    const relaciones = (...lista) => `${XML}<Relationships xmlns="${PAQUETE}/relationships">${lista.join("")}</Relationships>`;
    const parte = (nombre, tipo) => `<Override PartName="/xl/${nombre}.xml" ContentType="${TIPOS}.${tipo}+xml"/>`;
    const archivos = {
        "[Content_Types].xml": `${XML}<Types xmlns="${PAQUETE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${parte(
            "workbook", "sheet.main"
        )}${parte("worksheets/sheet1", "worksheet")}${parte("styles", "styles")}${parte("sharedStrings", "sharedStrings")}</Types>`,
        "_rels/.rels": relaciones(relacion(1, "officeDocument", "xl/workbook.xml")),
        "xl/workbook.xml": `${XML}<workbook xmlns="${MAIN}" xmlns:r="${RELS}"><sheets><sheet name="Pedido" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">Pedido!$${filaTitulos}:$${filaTitulos}</definedName></definedNames></workbook>`,
        "xl/_rels/workbook.xml.rels": relaciones(
            relacion(1, "worksheet", "worksheets/sheet1.xml"),
            relacion(2, "styles", "styles.xml"),
            relacion(3, "sharedStrings", "sharedStrings.xml")
        ),
        "xl/styles.xml": ESTILOS,
        "xl/sharedStrings.xml": `${XML}<sst xmlns="${MAIN}" uniqueCount="${textos.size}">${[...textos.keys()]
            .map((texto) => `<si><t xml:space="preserve">${escapar(texto)}</t></si>`)
            .join("")}</sst>`,
        "xl/worksheets/sheet1.xml": hoja,
    };
    return zipSync(Object.fromEntries(Object.entries(archivos).map(([ruta, xml]) => [ruta, strToU8(xml)])));
}
