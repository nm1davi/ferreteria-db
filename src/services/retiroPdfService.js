// Generación del PDF de "Retiro de materiales".
// Este módulo se carga bajo demanda (import dinámico) para no sumar jsPDF
// ni las fuentes (~600 KB) al bundle inicial de la app.
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { GabaritoBold, TitilliumRegular, TitilliumBold, RobotoLight } from "../assets/pdf/fuentes";
import { logoImage } from "../assets/pdf/logoRetiro";
import { calcularTotalConIva, formatearFecha, formatearMoneda } from "../utils/formato";
import { IVA } from "../constants";

// ---------- Estilo del documento ----------
const MARGEN = 40;
const AZUL = [19, 124, 170]; // #137CAA, azul de la marca
const AZUL_OSCURO = [14, 42, 71];
const TEXTO = [24, 32, 45];
const GRIS = [110, 120, 136];
const GRIS_CLARO = [243, 246, 250];
const BORDE = [220, 227, 236];

const registrarFuentes = (pdf) => {
    pdf.addFileToVFS("Gabarito-Bold.ttf", GabaritoBold);
    pdf.addFont("Gabarito-Bold.ttf", "Gabarito", "bold");

    pdf.addFileToVFS("Titillium-Regular.ttf", TitilliumRegular);
    pdf.addFont("Titillium-Regular.ttf", "Titillium", "normal");

    pdf.addFileToVFS("Titillium-Bold.ttf", TitilliumBold);
    pdf.addFont("Titillium-Bold.ttf", "Titillium", "bold");

    pdf.addFileToVFS("Roboto-Light.ttf", RobotoLight);
    pdf.addFont("Roboto-Light.ttf", "Roboto", "light");
};

const texto = (pdf, contenido, x, y, { fuente = "Titillium", estilo = "normal", tamanio = 10, color = TEXTO, ...opciones } = {}) => {
    pdf.setFont(fuente, estilo);
    pdf.setFontSize(tamanio);
    pdf.setTextColor(...color);
    pdf.text(String(contenido ?? ""), x, y, opciones);
};

/** Etiqueta chica gris + valor en negrita debajo (recorta si no entra en el ancho) */
const dato = (pdf, etiqueta, valor, x, y, ancho) => {
    texto(pdf, etiqueta, x, y, { tamanio: 8.5, color: GRIS });
    pdf.setFont("Titillium", "bold");
    pdf.setFontSize(11.5);
    const lineas = pdf.splitTextToSize(String(valor || "–"), ancho);
    texto(pdf, lineas[0] + (lineas.length > 1 ? "…" : ""), x, y + 15, { estilo: "bold", tamanio: 11.5 });
};

function dibujarEncabezado(pdf, { retiroId, fechaCreacion }, anchoPagina) {
    // Logo + nombre
    if (logoImage) pdf.addImage(logoImage, "PNG", MARGEN, 34, 52, 52);
    texto(pdf, "FERRETERÍA INDUSTRIAL", MARGEN + 64, 60, { fuente: "Gabarito", estilo: "bold", tamanio: 21 });
    texto(pdf, "Retiro de materiales", MARGEN + 64, 78, { tamanio: 11, color: GRIS });

    // Recuadro con número y fecha
    const anchoCaja = 150;
    const xCaja = anchoPagina - MARGEN - anchoCaja;
    pdf.setFillColor(...GRIS_CLARO);
    pdf.setDrawColor(...BORDE);
    pdf.roundedRect(xCaja, 32, anchoCaja, 58, 6, 6, "FD");
    texto(pdf, "N° de retiro", xCaja + 12, 48, { tamanio: 8.5, color: GRIS });
    texto(pdf, retiroId, xCaja + 12, 66, { fuente: "Gabarito", estilo: "bold", tamanio: 15, color: AZUL_OSCURO });
    texto(pdf, `Fecha: ${formatearFecha(fechaCreacion) || "–"}`, xCaja + 12, 82, { tamanio: 9.5, color: GRIS });

    // Línea de marca
    pdf.setDrawColor(...AZUL);
    pdf.setLineWidth(2);
    pdf.line(MARGEN, 104, anchoPagina - MARGEN, 104);
    pdf.setLineWidth(0.5);
}

function dibujarDatos(pdf, { senores, quienRetira, destinoDeMaterial, ordenDeCompra }, anchoPagina) {
    const ancho = anchoPagina - MARGEN * 2;
    const y = 120;
    pdf.setFillColor(...GRIS_CLARO);
    pdf.roundedRect(MARGEN, y, ancho, 86, 6, 6, "F");

    const columna = (ancho - 40) / 2;
    const xIzq = MARGEN + 16;
    const xDer = MARGEN + 24 + columna;

    dato(pdf, "Señor/es", senores?.toUpperCase(), xIzq, y + 22, columna);
    dato(pdf, "Quien retira", quienRetira?.toUpperCase(), xDer, y + 22, columna);
    dato(pdf, "Destino de materiales", destinoDeMaterial?.toUpperCase(), xIzq, y + 58, columna);
    dato(pdf, "Orden de compra", ordenDeCompra, xDer, y + 58, columna);

    return y + 86;
}

function dibujarTabla(pdf, items, yInicio, anchoPagina) {
    const ancho = anchoPagina - MARGEN * 2;

    autoTable(pdf, {
        startY: yInicio + 18,
        margin: { left: MARGEN, right: MARGEN, bottom: 60 },
        head: [["Cant.", "Descripción", "P. unitario", "P. total"]],
        body: items.map((item) => [
            item.cantidad,
            item.descripcion,
            "$ " + formatearMoneda(item.precioUnitario),
            "$ " + formatearMoneda(item.precioTotal),
        ]),
        theme: "plain",
        headStyles: {
            fillColor: AZUL,
            textColor: 255,
            font: "Gabarito",
            fontStyle: "bold",
            fontSize: 10,
            cellPadding: { top: 8, bottom: 8, left: 8, right: 8 },
        },
        styles: {
            font: "Roboto",
            fontStyle: "light",
            fontSize: 10.5,
            textColor: TEXTO,
            cellPadding: { top: 7, bottom: 7, left: 8, right: 8 },
            lineColor: BORDE,
        },
        bodyStyles: { lineWidth: { bottom: 0.5 } },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
            0: { halign: "center", cellWidth: 52 },
            1: { halign: "left", cellWidth: ancho - 52 - 105 - 105 },
            2: { halign: "right", cellWidth: 105 },
            3: { halign: "right", cellWidth: 105 },
        },
        didParseCell: ({ section, column, cell }) => {
            if (section === "head" && column.index > 1) cell.styles.halign = "right";
            if (section === "head" && column.index === 0) cell.styles.halign = "center";
        },
    });

    return pdf.lastAutoTable.finalY;
}

/** Agrega una página si el bloque no entra antes del pie */
const asegurarEspacio = (pdf, y, alto) => {
    const limite = pdf.internal.pageSize.getHeight() - 60;
    if (y + alto <= limite) return y;
    pdf.addPage();
    return MARGEN + 10;
};

function dibujarTotales(pdf, totalGeneral, yTabla, anchoPagina) {
    const ancho = 230;
    const x = anchoPagina - MARGEN - ancho;
    let y = asegurarEspacio(pdf, yTabla + 18, 100);

    const fila = (etiqueta, valor) => {
        texto(pdf, etiqueta, x + 12, y, { tamanio: 10.5, color: GRIS });
        texto(pdf, valor, x + ancho - 12, y, { tamanio: 10.5, align: "right" });
        y += 20;
    };

    y += 10;
    fila("Subtotal", "$ " + formatearMoneda(totalGeneral));
    fila(`IVA ${Math.round(IVA * 100)} %`, "$ " + formatearMoneda(Number(totalGeneral) * IVA));

    pdf.setFillColor(...AZUL_OSCURO);
    pdf.roundedRect(x, y - 8, ancho, 34, 6, 6, "F");
    texto(pdf, "TOTAL", x + 12, y + 13, { fuente: "Gabarito", estilo: "bold", tamanio: 12, color: [255, 255, 255] });
    texto(pdf, "$ " + formatearMoneda(calcularTotalConIva(totalGeneral)), x + ancho - 12, y + 13, {
        fuente: "Gabarito",
        estilo: "bold",
        tamanio: 14,
        color: [255, 255, 255],
        align: "right",
    });

    return y + 26;
}

function dibujarFirma(pdf, { firma, quienRetira }, yDesde, anchoPagina) {
    const y = asegurarEspacio(pdf, yDesde + 40, 130);
    const anchoBloque = 200;
    const xFirma = MARGEN + 10;
    const xAclaracion = anchoPagina - MARGEN - 10 - anchoBloque;
    const yLinea = y + 86;

    if (firma) {
        // Respeta la proporción de la firma para que no salga deformada
        const { width, height } = pdf.getImageProperties(firma);
        const maxAncho = anchoBloque - 20;
        const maxAlto = 80;
        const escala = Math.min(maxAncho / width, maxAlto / height);
        const w = width * escala;
        const h = height * escala;
        pdf.addImage(firma, "PNG", xFirma + (anchoBloque - w) / 2, yLinea - h - 2, w, h);
    }

    pdf.setDrawColor(...TEXTO);
    pdf.setLineWidth(0.8);
    pdf.line(xFirma, yLinea, xFirma + anchoBloque, yLinea);
    pdf.line(xAclaracion, yLinea, xAclaracion + anchoBloque, yLinea);

    texto(pdf, (quienRetira || "").toUpperCase(), xAclaracion + anchoBloque / 2, yLinea - 10, {
        estilo: "bold",
        tamanio: 13,
        align: "center",
    });

    texto(pdf, "Firma", xFirma + anchoBloque / 2, yLinea + 16, { estilo: "bold", tamanio: 10.5, align: "center" });
    texto(pdf, "Aclaración", xAclaracion + anchoBloque / 2, yLinea + 16, { estilo: "bold", tamanio: 10.5, align: "center" });

    if (firma) {
        texto(pdf, "Firmado digitalmente desde el celular", xFirma + anchoBloque / 2, yLinea + 30, {
            tamanio: 8,
            color: GRIS,
            align: "center",
        });
    }
}

function dibujarPies(pdf, retiroId, anchoPagina) {
    const total = pdf.getNumberOfPages();
    const alto = pdf.internal.pageSize.getHeight();

    for (let pagina = 1; pagina <= total; pagina++) {
        pdf.setPage(pagina);
        pdf.setDrawColor(...BORDE);
        pdf.setLineWidth(0.5);
        pdf.line(MARGEN, alto - 40, anchoPagina - MARGEN, alto - 40);
        texto(pdf, `DH Ferretería Industrial – Retiro de materiales ${retiroId}`, MARGEN, alto - 26, {
            tamanio: 8,
            color: GRIS,
        });
        texto(pdf, `Página ${pagina} de ${total}`, anchoPagina - MARGEN, alto - 26, {
            tamanio: 8,
            color: GRIS,
            align: "right",
        });
    }
}

/**
 * Arma el PDF de un retiro y devuelve el documento jsPDF (sin descargarlo).
 * @param {object} retiro { retiroId, senores, quienRetira, destinoDeMaterial, ordenDeCompra,
 *                          fechaCreacion, items, totalGeneral, firma }
 */
export function construirPdfRetiro(retiro) {
    const pdf = new jsPDF("p", "pt", "a4");
    const anchoPagina = pdf.internal.pageSize.getWidth();

    registrarFuentes(pdf);

    dibujarEncabezado(pdf, retiro, anchoPagina);
    const yDatos = dibujarDatos(pdf, retiro, anchoPagina);
    const yTabla = dibujarTabla(pdf, retiro.items, yDatos, anchoPagina);
    const yTotales = dibujarTotales(pdf, retiro.totalGeneral, yTabla, anchoPagina);
    dibujarFirma(pdf, retiro, yTotales, anchoPagina);
    dibujarPies(pdf, retiro.retiroId, anchoPagina);

    return pdf;
}

/** Genera y descarga el PDF de un retiro (ej: RETIRO-0001.pdf) */
export function generarPdfRetiro(retiro) {
    construirPdfRetiro(retiro).save(`${retiro.retiroId}.pdf`);
}
