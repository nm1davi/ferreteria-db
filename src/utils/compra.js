import { MEDIDAS, MODALIDADES, PERSONALIZADA, PRECIO_POR } from "../constants/ordenes";
import { textoCantidad } from "./valorizacion";

/**
 * Modalidad de compra de una línea: { modalidad, nombre, contenido, medida, precioPor }, o null si no se configuró.
 * La cantidad de la línea son las presentaciones. `contenido` (null si no se indicó) es lo que trae cada una,
 * en `medida`. El precio nunca se convierte: `precioPor` dice a qué corresponde.
 */
const CAMPOS = ["modalidad", "nombre", "contenido", "medida", "precioPor"];
export const mismaCompra = (a, b) => CAMPOS.every((campo) => (a?.[campo] ?? null) === (b?.[campo] ?? null));

const segun = (cantidad, [singular, plural]) => (cantidad === 1 ? singular : plural);

/** "caja" o "cajas"; si es personalizada, como se escribió */
export const nombreDePresentacion = ({ modalidad, nombre }, cantidad = 1) =>
    modalidad === PERSONALIZADA ? nombre || "presentación" : segun(cantidad, MODALIDADES[modalidad]);

/** Lo que acompaña a la cantidad: "cajas de 20 kg". Sin modalidad, la unidad escrita a mano. */
export function textoUnidad({ cantidad, unidad, compra }) {
    if (!compra) return unidad || "";
    const { contenido, medida } = compra;
    const presentacion = nombreDePresentacion(compra, cantidad);
    return contenido ? `${presentacion} de ${textoCantidad(contenido)} ${segun(contenido, MEDIDAS[medida])}` : presentacion;
}

/** A qué corresponde el precio de lista: "kg", "caja"; "" sin modalidad */
export const textoPrecioPor = (compra) => {
    if (!compra) return "";
    return compra.precioPor === PRECIO_POR.MEDIDA ? MEDIDAS[compra.medida][0] : nombreDePresentacion(compra);
};
