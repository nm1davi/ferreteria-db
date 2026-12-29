import * as pdfjsLib from "pdfjs-dist";
import { interpretarLista } from "../utils/leerListaPrecios";

pdfjsLib.GlobalWorkerOptions.workerSrc = `${process.env.PUBLIC_URL}/pdf.worker.min.js`;

/**
 * Lee la lista de precios de un proveedor. El archivo se procesa en el navegador, no se sube.
 * @param {(leidas: number, total: number) => void} alAvanzar
 */
export async function leerListaPdf(archivo, alAvanzar) {
    const tarea = pdfjsLib.getDocument({ data: await archivo.arrayBuffer() });
    try {
        const pdf = await tarea.promise;
        const paginas = [];
        for (let n = 1; n <= pdf.numPages; n++) {
            const pagina = await pdf.getPage(n);
            paginas.push((await pagina.getTextContent()).items);
            alAvanzar(n, pdf.numPages);
        }
        return interpretarLista(paginas);
    } finally {
        tarea.destroy();
    }
}

/**
 * Dibuja cada página de un PDF como imagen y la entrega por `alDibujar(url, numero, total)`.
 * Usa un solo lienzo: así un pedido largo no agota la memoria de la tablet.
 * @param {() => boolean} vigente si devuelve `false`, deja de dibujar
 */
export async function dibujarPdf(archivo, ancho, alDibujar, vigente) {
    // Sin las fuentes del sistema: se ve exactamente lo que hay en el archivo
    const tarea = pdfjsLib.getDocument({ data: await archivo.arrayBuffer(), disableFontFace: true });
    try {
        const pdf = await tarea.promise;
        const lienzo = document.createElement("canvas");
        for (let n = 1; n <= pdf.numPages && vigente(); n++) {
            const pagina = await pdf.getPage(n);
            const viewport = pagina.getViewport({ scale: ancho / pagina.getViewport({ scale: 1 }).width });
            lienzo.width = viewport.width;
            lienzo.height = viewport.height;
            await pagina.render({ canvasContext: lienzo.getContext("2d"), viewport }).promise;
            const imagen = await new Promise((resolver) => lienzo.toBlob(resolver));
            if (vigente()) alDibujar(URL.createObjectURL(imagen), n, pdf.numPages);
        }
    } finally {
        tarea.destroy();
    }
}
