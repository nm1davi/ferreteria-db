import { formatearFechaIso, hoyArgentina } from "./diasHabiles";

const MESES = "Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre".split(" ");

/**
 * Fecha del pedido, "aaaa-mm-dd": la que se eligió al revisarlo o, si no, la de creación en Argentina.
 * Recién creado, el servidor todavía no la devolvió: es hoy.
 */
export const fechaIsoDeOrden = ({ fecha, fechaCreacion }) => fecha || hoyArgentina(fechaCreacion?.toDate());

/** "29/12/2026": así se identifica un pedido en pantalla */
export const fechaDeOrden = (orden) => formatearFechaIso(fechaIsoDeOrden(orden));

/** Agrupa por mes, de lo más nuevo a lo más viejo: [{ clave, titulo: "Diciembre 2026", ordenes }] */
export function agruparPorMes(ordenes) {
    const momento = ({ fechaCreacion }) => fechaCreacion?.toMillis() ?? Number.MAX_SAFE_INTEGER;
    const meses = new Map();
    [...ordenes]
        .sort((a, b) => fechaIsoDeOrden(b).localeCompare(fechaIsoDeOrden(a)) || momento(b) - momento(a))
        .forEach((orden) => {
            const clave = fechaIsoDeOrden(orden).slice(0, 7);
            if (!meses.has(clave)) {
                const [anio, mes] = clave.split("-");
                meses.set(clave, { clave, titulo: `${MESES[Number(mes) - 1]} ${anio}`, ordenes: [] });
            }
            meses.get(clave).ordenes.push(orden);
        });
    return [...meses.values()];
}

/** Identifica un producto del catálogo. Los signos del código se escriben con su número: "A-1" no es "A/1". */
export const idDeProducto = ({ catalogoId, codigo }) =>
    `${catalogoId}_${codigo.replace(/[^\w.]/g, (signo) => `_${signo.charCodeAt(0)}_`)}`.replace(/\W/g, "_");
