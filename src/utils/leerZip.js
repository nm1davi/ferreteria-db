import { inflateSync } from "fflate";

const FIN_DEL_INDICE = 0x06054b50;
const ENTRADA = 0x02014b50;

const leer = async (archivo, desde, hasta) => new DataView(await archivo.slice(desde, hasta).arrayBuffer());

/**
 * Extrae solo los archivos pedidos de un .zip (un .xlsx lo es), leyendo del disco nada más que esas partes:
 * las fotos de una planilla de cientos de MB nunca se cargan en memoria.
 * @param {Blob} archivo
 * @param {(entrada: { nombre: string, tamanio: number }) => boolean} elegir
 * @returns {Promise<Object<string, Uint8Array>>}
 */
export async function leerZip(archivo, elegir) {
    // El índice está al final, seguido como mucho por un comentario de 64 KB
    const cola = await leer(archivo, Math.max(0, archivo.size - 65557), archivo.size);
    let fin = cola.byteLength - 22;
    while (fin >= 0 && cola.getUint32(fin, true) !== FIN_DEL_INDICE) fin--;
    if (fin < 0) throw new Error("El .zip está incompleto");

    const inicio = cola.getUint32(fin + 16, true);
    const indice = await leer(archivo, inicio, inicio + cola.getUint32(fin + 12, true));
    const entradas = [];
    for (let i = 0; i + 46 <= indice.byteLength && indice.getUint32(i, true) === ENTRADA; ) {
        const largoNombre = indice.getUint16(i + 28, true);
        entradas.push({
            nombre: new TextDecoder().decode(new Uint8Array(indice.buffer, i + 46, largoNombre)),
            comprimido: indice.getUint16(i + 10, true) !== 0,
            ocupa: indice.getUint32(i + 20, true),
            tamanio: indice.getUint32(i + 24, true),
            posicion: indice.getUint32(i + 42, true),
        });
        i += 46 + largoNombre + indice.getUint16(i + 30, true) + indice.getUint16(i + 32, true);
    }

    const contenidos = {};
    for (const { nombre, comprimido, ocupa, tamanio, posicion } of entradas.filter(elegir)) {
        const cabecera = await leer(archivo, posicion, posicion + 30);
        const desde = posicion + 30 + cabecera.getUint16(26, true) + cabecera.getUint16(28, true);
        const datos = new Uint8Array(await archivo.slice(desde, desde + ocupa).arrayBuffer());
        contenidos[nombre] = comprimido ? inflateSync(datos, { out: new Uint8Array(tamanio) }) : datos;
    }
    return contenidos;
}
