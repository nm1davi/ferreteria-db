import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { LOGO, MANROPE } from "../assets/pdf/marcaPedido";
import { formatearFechaIso } from "../utils/diasHabiles";

const EMPRESA = "DH Ferretería Industrial";

// Medidas en milímetros
const ANCHO = 210;
const ALTO = 297;
const MARGEN = 16;
const UTIL = ANCHO - MARGEN * 2;
const PIE = 17;
const DERECHA = ANCHO - MARGEN;

const MARINO = "#000945";
const AZUL = "#087EA4";
const TEXTO = "#172B4D";
const GRIS = "#4B5870";
const LINEA = "#D8DEE6";
const FRIO = "#F5F7F9";

const REEMPLAZOS = { "″": '"', "′": "'", "→": "-", "≥": ">=", "≤": "<=", "‐": "-", "‑": "-", "—": "–", "\t": " " };
const SIN_LETRA = /[^\u0020-\u007e\u00a0-\u017eΩμ–‘’“”•…⁄€∅−]/gu;

/** Lo que la tipografía no tiene se reemplaza, para que no salga un espacio vacío. */
const imprimible = (texto) =>
    String(texto)
        .replace(/[″′→≥≤‐‑—\t]/g, (letra) => REEMPLAZOS[letra])
        .replace(/[⅐-⅞]/g, (fraccion) => fraccion.normalize("NFKC"))
        .replace(/\p{Extended_Pictographic}\uFE0F?/gu, (simbolo) => (simbolo.charCodeAt(0) < 256 ? simbolo : ""))
        .replace(SIN_LETRA, "?");

/**
 * PDF de un pedido, con el diseño corporativo aprobado. La vista previa dibuja este mismo archivo.
 * @param {object} pedido lo que devuelve `prepararPedido`
 * @returns {ArrayBuffer}
 */
export function crearPdfPedido({ proveedor: nombre, fecha: fechaIso, despacho, contacto, conPrecios, items: crudos }) {
    const proveedor = imprimible(nombre);
    const fecha = formatearFechaIso(fechaIso);
    const items = crudos.map(({ cantidad, detalle, medida, codigo, precio }) => ({
        cantidad: imprimible(cantidad),
        detalle: imprimible(detalle),
        medida: imprimible(medida),
        codigo: imprimible(codigo),
        precio,
    }));
    const { direccion, telefono, correo } = contacto;

    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true, putOnlyUsedFonts: true });
    Object.entries(MANROPE).forEach(([peso, datos]) => {
        pdf.addFileToVFS(`Manrope-${peso}.ttf`, datos);
        pdf.addFont(`Manrope-${peso}.ttf`, `Manrope${peso}`, "normal");
    });

    const usar = (peso, tamanio) => {
        pdf.setFont(`Manrope${peso}`, "normal");
        pdf.setFontSize(tamanio);
    };
    const escribir = (texto, x, y, peso, tamanio, color, opciones) => {
        usar(peso, tamanio);
        pdf.setTextColor(color);
        pdf.text(texto, x, y, opciones);
    };
    const medir = (texto, peso, tamanio) => {
        usar(peso, tamanio);
        return pdf.getTextWidth(texto);
    };
    const filete = (y, color, grosor) => {
        pdf.setDrawColor(color);
        pdf.setLineWidth(grosor);
        pdf.line(MARGEN, y, DERECHA, y);
    };

    // El logotipo se dibuja con sus trazos originales: solo se escala, en proporción
    const dibujarLogo = (x, y, ancho) => {
        const puntos = 72 / 25.4;
        const escala = (ancho * puntos) / LOGO.w;
        const salida = pdf.internal.write;
        salida(
            "q",
            escala.toFixed(6),
            0,
            0,
            (-escala).toFixed(6),
            (x * puntos).toFixed(3),
            ((ALTO - y) * puntos).toFixed(3),
            "cm"
        );
        LOGO.p.forEach(([color, trazos]) => {
            salida([1, 3, 5].map((i) => (parseInt(color.slice(i, i + 2), 16) / 255).toFixed(4)).join(" ") + " rg");
            salida(trazos.map(([orden, puntosDelTrazo]) => `${puntosDelTrazo.join(" ")} ${orden}`.trim()).join("\n") + "\nf");
        });
        salida("Q");
    };

    // Trama hexagonal de la marca, en la esquina libre de la cabecera
    const dibujarTrama = () => {
        const w = 15;
        const h = (w * 48.5) / 56;
        pdf.setDrawColor("#E6E7ED");
        pdf.setLineWidth(0.3);
        [[1, 0], [2, 0], [3, 0], [2, 1], [3, 1]].forEach(([columna, fila]) => {
            const x = ANCHO - 4 * w + 6 + columna * w;
            const lados = [[w / 2, 0], [w / 4, h / 2], [-w / 4, h / 2], [-w / 2, 0], [-w / 4, -h / 2]];
            pdf.lines(lados, x + w / 4, -4 + fila * h, [1, 1], "S", true);
        });
    };

    // ---------- Cabecera de la primera página ----------
    dibujarTrama();
    dibujarLogo(MARGEN, 12, 52);
    escribir("Pedido a proveedor", MARGEN, 42.5, 800, 20, MARINO);
    filete(47, AZUL, 0.7);

    let finCabecera = 0;
    const bloque = (x, ancho, rotulo, valor, detalles = []) => {
        escribir(rotulo, x, 53, 400, 8, GRIS);
        let y = 58.2;
        const parrafo = (texto, peso, tamanio, color, alto) => {
            usar(peso, tamanio);
            pdf.splitTextToSize(texto, ancho).forEach((renglon) => {
                escribir(renglon, x, y, peso, tamanio, color);
                y += alto;
            });
        };
        parrafo(valor, 600, 11, MARINO, 4.8);
        detalles.forEach((detalle) => parrafo(detalle, 400, 8.5, TEXTO, 4.1));
        finCabecera = Math.max(finCabecera, y);
    };
    bloque(MARGEN, 46, "Proveedor", proveedor);
    bloque(MARGEN + 50, 26, "Fecha", fecha);
    bloque(MARGEN + 78, 39, "Despacho", imprimible(despacho));
    bloque(
        MARGEN + 121,
        UTIL - 121,
        "Solicita",
        EMPRESA,
        [direccion, telefono, correo].filter(Boolean).map(imprimible)
    );

    // ---------- Tabla: columnas según el contenido; el detalle toma lo que queda ----------
    const RELLENO = 2.6;
    const anchoDe = (titulo, valores, minimo, maximo) =>
        Math.min(
            maximo,
            Math.max(
                minimo,
                medir(titulo, 600, 9) + RELLENO * 2 + 0.6,
                ...valores.map((valor) => medir(valor, 400, 9) + RELLENO * 2 + 0.6)
            )
        );
    // Juegos y exhibidores: su contenido ocupa el ancho de dos columnas
    const esLargo = ({ medida }) => medida.length > 90;

    const titulos = ["Cant.", "Descripción", "Medida", "Código"];
    const anchos = [
        anchoDe("Cant.", items.map((i) => i.cantidad), 15, 34),
        0,
        0,
        anchoDe("Código", items.map((i) => i.codigo), 26, 40),
    ];
    if (conPrecios) {
        titulos.push("Precio de lista");
        anchos.push(anchoDe("Precio de lista", items.map((i) => i.precio), 26, 40));
    }
    const libre = UTIL - anchos.reduce((suma, ancho) => suma + ancho, 0);
    const idealDetalle = anchoDe("Descripción", items.map((i) => i.detalle), 45, 1e4);
    const idealMedida = anchoDe("Medida", items.filter((i) => !esLargo(i)).map((i) => i.medida), 26, 1e4);
    const sobra = libre - idealDetalle - idealMedida;
    if (sobra >= 0) {
        anchos[1] = idealDetalle + sobra * 0.5;
        anchos[2] = idealMedida + sobra * 0.3;
        anchos[3] += sobra * 0.2;
    } else {
        const raizMedida = Math.sqrt(idealMedida);
        const proporcion = (libre * raizMedida) / (raizMedida + Math.sqrt(idealDetalle));
        anchos[2] = Math.min(idealMedida, Math.max(26, Math.min(libre - 45, proporcion)));
        anchos[1] = libre - anchos[2];
    }

    const esNumerica = (columna) => columna === 0 || columna === 4;
    autoTable(pdf, {
        startY: finCabecera + 0.8,
        margin: { left: MARGEN, right: MARGEN, top: 32, bottom: PIE + 1.5 },
        tableWidth: UTIL,
        head: [titulos],
        body: items.map((item) => [
            item.cantidad,
            ...(esLargo(item)
                ? [{ content: `${item.detalle}\n${item.medida}`, colSpan: 2 }]
                : [item.detalle, item.medida || "–"]),
            item.codigo || "–",
            ...(conPrecios ? [item.precio || "–"] : []),
        ]),
        theme: "plain",
        showHead: "everyPage",
        rowPageBreak: "avoid",
        styles: {
            font: "Manrope400",
            fontStyle: "normal",
            fontSize: 9,
            textColor: TEXTO,
            cellPadding: { top: 0.95, bottom: 0.95, left: RELLENO, right: RELLENO },
            valign: "top",
            overflow: "linebreak",
            minCellHeight: 5.5,
        },
        headStyles: {
            font: "Manrope600",
            fontStyle: "normal",
            fontSize: 9,
            fillColor: MARINO,
            textColor: "#FFFFFF",
            minCellHeight: 7.2,
            valign: "middle",
        },
        bodyStyles: { lineWidth: { bottom: 0.15 }, lineColor: LINEA },
        alternateRowStyles: { fillColor: FRIO },
        columnStyles: Object.fromEntries(
            anchos.map((cellWidth, i) => [
                i,
                {
                    cellWidth,
                    halign: esNumerica(i) ? "right" : "left",
                    ...(i === 0 && { font: "Manrope600", textColor: MARINO }),
                },
            ])
        ),
        didParseCell: ({ section, column, cell }) => {
            if (section === "head" && esNumerica(column.index)) cell.styles.halign = "right";
        },
    });

    // ---------- Cierre: confirma que el pedido termina acá ----------
    let y = pdf.lastAutoTable.finalY + 6.5;
    if (y > ALTO - PIE - 0.5) {
        pdf.addPage();
        y = 36;
    }
    pdf.setDrawColor(AZUL);
    pdf.setLineWidth(0.45);
    pdf.lines([[1.5, 0], [0.75, 1.3], [-0.75, 1.3], [-1.5, 0], [-0.75, -1.3]], MARGEN + 1.15, y - 2.5, [1, 1], "S", true);
    const cantidad = `${items.length} ${items.length === 1 ? "producto" : "productos"}`;
    escribir(`Fin del pedido: ${cantidad}`, MARGEN + 5.4, y, 600, 9, MARINO);

    // ---------- Cabecera de continuación y pie, con el total de páginas ya conocido ----------
    const paginas = pdf.getNumberOfPages();
    const pie = [EMPRESA, telefono, correo].filter(Boolean).map(imprimible).join("  ·  ");
    for (let pagina = 1; pagina <= paginas; pagina++) {
        pdf.setPage(pagina);
        if (pagina > 1) {
            dibujarLogo(MARGEN, 10, 38);
            usar(600, 11);
            const renglones = pdf.splitTextToSize(`Pedido a ${proveedor}`, 128);
            const inicio = renglones.length > 1 ? 13.5 : 16.5;
            renglones.forEach((renglon, i) =>
                escribir(renglon, DERECHA, inicio + i * 4.6, 600, 11, MARINO, { align: "right" })
            );
            escribir(fecha, DERECHA, inicio + renglones.length * 4.6 + 0.4, 400, 8.5, GRIS, { align: "right" });
            filete(26.5, AZUL, 0.7);
        }
        filete(ALTO - PIE + 2, LINEA, 0.2);
        escribir(pie, MARGEN, ALTO - PIE + 7, 400, 8, GRIS);
        escribir(`Página ${pagina} de ${paginas}`, DERECHA, ALTO - PIE + 7, 600, 8, MARINO, { align: "right" });
    }
    pdf.setProperties({ title: `Pedido a ${proveedor} ${fecha}`, author: EMPRESA, subject: "Pedido a proveedor" });
    pdf.setLanguage("es-AR");
    return pdf.output("arraybuffer");
}
