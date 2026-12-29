// "PEDIDOS-PROVEEDORES" ya es de Trazabilidad: acá se guardan los pedidos que se confeccionan
export const COLECCION_ORDENES = "ORDENES-PROVEEDORES";
export const COLECCION_CONTADORES = "CONTADORES-PROVEEDORES"; // cantidad de pedidos por proveedor
export const COLECCION_CONDICIONES = "CONDICIONES-PROVEEDORES"; // un documento por proveedor

export const ESTADO_ORDEN = Object.freeze({
    EN_PREPARACION: "en-preparacion",
    ENVIADO: "enviado",
});

export const ETIQUETA_ESTADO_ORDEN = Object.freeze({
    [ESTADO_ORDEN.EN_PREPARACION]: "En preparación",
    [ESTADO_ORDEN.ENVIADO]: "Enviado",
});

/** Hasta que se configuran. Los valores reales se cargan desde la aplicación, nunca en el código. */
export const CONDICIONES_INICIALES = Object.freeze({
    descuento: 0,
    ivaIncluido: true,
    presupuestoMinimo: null,
    presupuestoMaximo: null,
});
