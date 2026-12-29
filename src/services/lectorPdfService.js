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
