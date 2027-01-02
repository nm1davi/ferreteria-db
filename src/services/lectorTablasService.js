import * as pdfjsLib from "pdfjs-dist";
import { leerCsv, leerXlsx, PlanillaEnorme } from "../utils/leerExcel";
import { tablaDePdf } from "../utils/tablaDePdf";

pdfjsLib.GlobalWorkerOptions.workerSrc = `${process.env.PUBLIC_URL}/pdf.worker.min.js`;

const MB = 1024 * 1024;
const MAXIMO_PDF = 500 * MB;
const MAXIMO_TEXTO = 40 * MB;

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

/** Abre el PDF entregando el archivo completo al lector, sin dejar otra copia en memoria */
async function abrirPdf(archivo) {
    if (archivo.size > MAXIMO_PDF) {
        throw new ArchivoNoLegible("El PDF pesa más de 500 MB. Dividilo en partes y cargá cada una como un catálogo.");
    }
    let datos;
    try {
        datos = await archivo.arrayBuffer();
    } catch (error) {
        console.error("Error al cargar el PDF en memoria:", error);
        throw new ArchivoNoLegible("Este dispositivo no pudo abrir un archivo tan pesado. Probá desde una computadora.");
    }
    return pdfjsLib.getDocument({ data: datos });
}

async function leerPdf(archivo, alAvanzar) {
    const tarea = await abrirPdf(archivo);
    try {
        const pdf = await tarea.promise;
        const paginas = [];
        for (let n = 1; n <= pdf.numPages; n++) {
            const pagina = await pdf.getPage(n);
            const { items } = await pagina.getTextContent(); // solo el texto: las fotos no se procesan
            paginas.push(items.map(({ str, transform, width, height }) => ({ str, transform, width, height })));
            pagina.cleanup();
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
    const bytes = new Uint8Array(await archivo.slice(0, 4).arrayBuffer());

    let hojas;
    if (empiezaCon(bytes, 0x25, 0x50, 0x44, 0x46)) {
        hojas = await leerPdf(archivo, alAvanzar);
    } else if (empiezaCon(bytes, 0x50, 0x4b)) {
        try {
            hojas = await leerXlsx(archivo);
        } catch (error) {
            if (error instanceof PlanillaEnorme) {
                throw new ArchivoNoLegible("La planilla tiene demasiados datos. Separala en varios archivos.");
            }
            console.error("Error al abrir la planilla:", error);
            throw new ArchivoNoLegible("No se pudo abrir la planilla. Abrila en Excel y guardala de nuevo como .xlsx.");
        }
        if (!hojas.length) throw new ArchivoNoLegible("No es una planilla de Excel. Tiene que ser .xlsx, .csv o PDF.");
    } else if (empiezaCon(bytes, 0xd0, 0xcf, 0x11, 0xe0)) {
        throw new ArchivoNoLegible("Es un Excel antiguo (.xls) o con contraseña. Abrilo y guardalo como “Libro de Excel (.xlsx)”.");
    } else if (/\.(csv|txt)$/i.test(archivo.name)) {
        if (archivo.size > MAXIMO_TEXTO) throw new ArchivoNoLegible("El archivo tiene demasiados datos. Separalo en varios.");
        hojas = [{ nombre: "", filas: leerCsv(new Uint8Array(await archivo.arrayBuffer())) }];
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
