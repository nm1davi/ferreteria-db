import { IVA } from "../constants";

const formatoMoneda = new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

/** 1234.5 → "1.234,50" */
export const formatearMoneda = (valor) => formatoMoneda.format(Number(valor) || 0);

/** Date → "dd/mm/aaaa" (o "" si no hay fecha) */
export const formatearFecha = (fecha) => (fecha ? fecha.toLocaleDateString("es-AR") : "");

/** Date → "dd/mm" (o "" si no hay fecha) */
export const formatearDiaMes = (fecha) =>
    fecha ? fecha.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" }) : "";

/** Timestamp de Firestore → Date | null */
export const timestampADate = (timestamp) => (timestamp?.toDate ? timestamp.toDate() : null);

/** "ALTOS_DEL_PLATA" → "ALTOS DEL PLATA" */
export const nombreEmpresaDesdeId = (empresaId) => empresaId.replace(/_/g, " ");

/** Suma los precios totales de una lista de items */
export const calcularTotalItems = (items) =>
    items.reduce((acc, item) => acc + (item.precioTotal || 0), 0);

/** Subtotal + IVA */
export const calcularTotalConIva = (subtotal) => {
    const base = Number(subtotal ?? 0);
    return base + base * IVA;
};

/** 2048 → "2.0 KB" */
export const formatearTamanioArchivo = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    return `${(kb / 1024).toFixed(1)} MB`;
};
