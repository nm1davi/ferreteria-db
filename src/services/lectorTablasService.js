import * as pdfjsLib from "pdfjs-dist";
import { leerCsv, leerXlsx } from "../utils/leerExcel";
import { tablaDePdf } from "../utils/tablaDePdf";

pdfjsLib.GlobalWorkerOptions.workerSrc = `${process.env.PUBLIC_URL}/pdf.worker.min.js`;

const MAXIMO_ARCHIVO = 40 * 1024 * 1024;

/** Error con un mensaje para mostrar tal cual */
export class ArchivoNoLegible extends Error {}

const empiezaCon = (bytes, ...firma) => firma.every((valor, i) => bytes[i] === valor);

/** Todas las filas con el mismo ancho, sin las vacías ni las columnas sin datos */
function emparejar(filas) {
    const conDatos = filas.filter(({ celdas }) => celdas.some((celda) => String(celda).trim()));
    const ancho = conDatos.reduce((maximo, { celdas }) => Math.max(maximo, celdas.length), 0);
    const usadas = Array.from({ length: ancho }, (_, i) => i).filter((i) =>
        conDatos.some(({ celdas }) => String(celdas[i] ?? "").trim())
    );
    return conDatos.map((fila) => ({ ...fila, celdas: usadas.map((i) => fila.celdas[i] ?? "") }));
}

async function leerPdf(bytes, alAvanzar) {
    const tarea = pdfjsLib.getDocument({ data: bytes });
    try {
        const pdf = await tarea.promise;
        const paginas = [];
        for (let n = 1; n <= pdf.numPages; n++) {
            const pagina = await pdf.getPage(n);
            paginas.push((await pagina.getTextContent()).items);
            alAvanzar(`Leyendo página ${n} de ${pdf.numPages}...`);
        }
        const letras = paginas.flat().reduce((suma, { str }) => suma + str.trim().length, 0);
        if (letras < paginas.length * 20) {
            throw new ArchivoNoLegible("Este PDF es una imagen escaneada y no tiene texto. Pedile al proveedor el Excel o el PDF original.");
        }
        const filas = tablaDePdf(paginas);
        if (!filas.length) throw new ArchivoNoLegible("No se reconoce una tabla con precios en este PDF. Probá con la lista en Excel.");
        return [{ nombre: "", filas }];
    } catch (error) {
        if (error.name === "PasswordException") throw new ArchivoNoLegible("El PDF tiene contraseña. Pedilo sin protección.");
        if (error.name === "InvalidPDFException") throw new ArchivoNoLegible("El PDF está dañado. Descargalo de nuevo.");
        throw error;
    } finally {
        tarea.destroy();
    }
}

/**
 * Lee una lista de precios como tabla, sin interpretarla. Se procesa en el navegador, no se sube.
 * @returns [{ nombre, filas: [{ pagina, celdas }] }] un PDF tiene una sola hoja, sin nombre
 */
export async function leerTablas(archivo, alAvanzar) {
    if (archivo.size > MAXIMO_ARCHIVO) throw new ArchivoNoLegible("El archivo pesa demasiado. El máximo es 40 MB.");
    const bytes = new Uint8Array(await archivo.arrayBuffer());

    let hojas;
    if (empiezaCon(bytes, 0x25, 0x50, 0x44, 0x46)) {
        hojas = await leerPdf(bytes, alAvanzar);
    } else if (empiezaCon(bytes, 0x50, 0x4b)) {
        try {
            hojas = leerXlsx(bytes);
        } catch (error) {
            console.error("Error al abrir la planilla:", error);
            throw new ArchivoNoLegible("No se pudo abrir la planilla. Abrila en Excel y guardala de nuevo como .xlsx.");
        }
        if (!hojas.length) throw new ArchivoNoLegible("No es una planilla de Excel. Tiene que ser .xlsx, .csv o PDF.");
    } else if (empiezaCon(bytes, 0xd0, 0xcf, 0x11, 0xe0)) {
        throw new ArchivoNoLegible("Es un Excel antiguo (.xls) o con contraseña. Abrilo y guardalo como “Libro de Excel (.xlsx)”.");
    } else if (/\.(csv|txt)$/i.test(archivo.name)) {
        hojas = [{ nombre: "", filas: leerCsv(bytes) }];
    } else {
        throw new ArchivoNoLegible("Ese tipo de archivo no se puede leer. Tiene que ser Excel (.xlsx), .csv o PDF.");
    }

    const conDatos = hojas
        .map(({ nombre, filas }) => ({
            nombre,
            filas: emparejar(filas.map((fila) => (Array.isArray(fila) ? { pagina: null, celdas: fila } : fila))),
        }))
        .filter(({ filas }) => filas.length > 0 && filas[0].celdas.length > 1);
    if (!conDatos.length) throw new ArchivoNoLegible("El archivo no tiene una tabla con datos.");
    return conDatos;
}
