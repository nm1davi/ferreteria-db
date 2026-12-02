import * as pdfjsLib from "pdfjs-dist";

// Worker servido desde /public (debe coincidir con la versión de pdfjs-dist)
pdfjsLib.GlobalWorkerOptions.workerSrc = `${process.env.PUBLIC_URL}/pdf.worker.min.js`;

/** Renderiza la primera página de un PDF y la devuelve como data URL PNG */
export async function pdfFirstPageToPngDataUrl(file, scale = 2) {
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pagina = await pdf.getPage(1);
    const viewport = pagina.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);

    await pagina.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;

    return canvas.toDataURL("image/png");
}
