import { formatearMoneda } from "./formato";

/** Los precios de lista se guardan en centavos, con IVA incluido. `null` = la lista no trae precio. */
export const textoPrecio = (centavos) => (centavos === null ? "Sin precio" : `$ ${formatearMoneda(centavos / 100)}`);

/** 12.345 → "+12,3 %" */
export const textoVariacion = (porcentaje) =>
    `${porcentaje > 0 ? "+" : ""}${porcentaje.toLocaleString("es-AR", { maximumFractionDigits: 1 })} %`;

/** 2071 → "2.071 productos" */
export const contar = (cantidad, singular, plural) =>
    `${cantidad.toLocaleString("es-AR")} ${cantidad === 1 ? singular : plural}`;

/** Dónde figura en la lista. Una planilla no tiene páginas. */
export const origenDe = ({ marca, pagina }) => (pagina ? `${marca}, página ${pagina}` : marca);
