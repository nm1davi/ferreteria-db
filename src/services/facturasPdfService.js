// Arma la "factura final": página 1 de la factura de ARCA (rasterizada) + logo
// + todos los PDFs de retiros anexados. Se carga bajo demanda (import dinámico).
import { PDFDocument } from "pdf-lib";
import { pdfFirstPageToPngDataUrl } from "./pdfRasterize";
import { logoImage } from "../assets/pdf/logoFactura";

const TAMANIO_A4 = [595.28, 841.89]; // en puntos

// Posición del logo sobre la factura (arriba a la izquierda)
const LOGO = {
    ancho: 241,
    alto: 50,
    margenIzquierdo: 20.1,
    margenSuperior: 47.66,
};

function dataUrlToUint8Array(dataUrl) {
    const binario = atob(dataUrl.split(",")[1]);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    return bytes;
}

export async function generarFacturaFinal({ facturaFile, retiroFiles = [] }) {
    if (!facturaFile) throw new Error("Falta seleccionar la factura.");

    // 1) Rasterizar la página 1 de la factura a PNG (evita que salga en blanco)
    const facturaPng = dataUrlToUint8Array(await pdfFirstPageToPngDataUrl(facturaFile, 2));

    // 2) Crear el PDF final con la factura ocupando toda la hoja
    const pdfFinal = await PDFDocument.create();
    const pagina = pdfFinal.addPage(TAMANIO_A4);
    const { width, height } = pagina.getSize();

    const imagenFactura = await pdfFinal.embedPng(facturaPng);
    pagina.drawImage(imagenFactura, { x: 0, y: 0, width, height });

    // 3) Logo arriba a la izquierda
    const imagenLogo = await pdfFinal.embedPng(dataUrlToUint8Array(logoImage));
    pagina.drawImage(imagenLogo, {
        x: LOGO.margenIzquierdo,
        y: height - LOGO.margenSuperior - LOGO.alto,
        width: LOGO.ancho,
        height: LOGO.alto,
    });

    // 4) Anexar todas las páginas de cada retiro
    for (const retiroFile of retiroFiles) {
        const retiroPdf = await PDFDocument.load(await retiroFile.arrayBuffer(), {
            ignoreEncryption: true,
        });
        const paginas = await pdfFinal.copyPages(retiroPdf, retiroPdf.getPageIndices());
        paginas.forEach((p) => pdfFinal.addPage(p));
    }

    // 5) Exportar
    const bytesFinales = await pdfFinal.save();
    return new Blob([bytesFinales], { type: "application/pdf" });
}
