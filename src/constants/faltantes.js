export const COLECCION_FALTANTES = "FALTANTES-PROVEEDORES";

// Un faltante nunca se borra: cambia de estado
export const ESTADO_FALTANTE = Object.freeze({
    PENDIENTE: "pendiente",
    ATENDIDO: "atendido", // su pedido se envió
    DESCARTADO: "descartado",
});
