import { separar } from "./buscarProductos";

const palabrasDe = ({ familia, descripcion }) => new Set(separar(`${familia ?? ""} ${descripcion}`));

const contiene = (grande, chico) => [...chico].every((palabra) => grande.has(palabra));

/**
 * Pendientes que pueden ser el mismo producto. Los del catálogo se comparan por código.
 * Si alguno se anotó a mano se comparan las palabras: "llave combinada 10" y "LLAVES COMBINADAS (MM) 10 mm".
 */
export function buscarYaAnotados(producto, pendientes) {
    const palabras = palabrasDe(producto);
    return pendientes.filter((anotado) => {
        if (producto.codigo && anotado.codigo) {
            return producto.codigo === anotado.codigo && producto.catalogoId === anotado.catalogoId;
        }
        const otras = palabrasDe(anotado);
        const [chico, grande] = palabras.size <= otras.size ? [palabras, otras] : [otras, palabras];
        const iguales = chico.size === grande.size;
        // Una sola palabra en común ("pinza") no alcanza para avisar
        return chico.size > 0 && (iguales || chico.size > 1) && contiene(grande, chico);
    });
}

/** "maria@empresa.com" → "maria" */
export const nombreUsuario = (email) => (email ?? "").split("@")[0];

/** Timestamp de Firestore → "29/12 14:05" */
export const textoMomento = (timestamp) =>
    timestamp
        ? timestamp.toDate().toLocaleString("es-AR", {
              day: "2-digit",
              month: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
          })
        : "Recién";
