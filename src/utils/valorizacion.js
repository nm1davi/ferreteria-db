import { IVA } from "../constants";

/** Hasta tres decimales, sin arrastrar errores de coma flotante */
export const redondearCantidad = (cantidad) => Math.round(cantidad * 1000) / 1000;

/** 2.5 → "2,5" */
export const textoCantidad = (cantidad) => String(redondearCantidad(cantidad)).replace(".", ",");

/** "2,5" o "2.5" → 2.5; null si no es un número */
export function leerNumero(texto) {
    const limpio = texto.trim().replace(",", ".");
    return /^(\d+\.?\d*|\.\d+)$/.test(limpio) ? redondearCantidad(Number(limpio)) : null;
}

/** "1.234,50", "1234,5" o "1.234" → centavos; null si no es un importe */
export function leerImporte(texto) {
    const limpio = texto.replace(/[$\s]/g, "");
    if (/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(limpio)) {
        return Math.round(Number(limpio.replace(/\./g, "").replace(",", ".")) * 100);
    }
    return /^\d+\.\d{1,2}$/.test(limpio) ? Math.round(Number(limpio) * 100) : null;
}

/** Cantidad orientativa de un faltante: "2 cajas" → { cantidad: 2, unidad: "cajas" } */
export function separarCantidad(texto) {
    const partes = texto.trim().match(/^(\d+(?:[.,]\d+)?)(?:\s*([\p{L}].*))?$/u);
    return partes ? { cantidad: leerNumero(partes[1]), unidad: partes[2] ?? "" } : { cantidad: null, unidad: "" };
}

/** Importe de lista en centavos; null si el producto no tiene precio */
export const importeLinea = ({ precio, cantidad }) =>
    precio === null ? null : Math.round(precio * redondearCantidad(cantidad));

/**
 * Valoriza un pedido, en centavos. Los productos sin precio no suman: se informan aparte.
 * El descuento se aplica sobre los precios de lista, que no se modifican.
 */
export function valorizar(lineas, { descuento, ivaIncluido }) {
    const importes = lineas.map(importeLinea);
    const subtotal = importes.reduce((suma, importe) => suma + (importe ?? 0), 0);
    const descontado = Math.round((subtotal * descuento) / 100);
    const iva = ivaIncluido ? 0 : Math.round((subtotal - descontado) * IVA);
    return {
        subtotal,
        descontado,
        iva,
        total: subtotal - descontado + iva,
        sinPrecio: importes.filter((importe) => importe === null).length,
    };
}

export const PRESUPUESTO = Object.freeze({ DEBAJO: "debajo", DENTRO: "dentro", ENCIMA: "encima" });

/** Ubica el total en el rango orientativo; null si el proveedor no tiene uno configurado. */
export function ubicarEnPresupuesto(total, { presupuestoMinimo, presupuestoMaximo }) {
    if (!presupuestoMaximo) return null;
    if (total < (presupuestoMinimo ?? 0)) return PRESUPUESTO.DEBAJO;
    return total > presupuestoMaximo ? PRESUPUESTO.ENCIMA : PRESUPUESTO.DENTRO;
}
