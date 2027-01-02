// "PEDIDOS-PROVEEDORES" ya es de Trazabilidad: acá se guardan los pedidos que se confeccionan
export const COLECCION_ORDENES = "ORDENES-PROVEEDORES";
export const COLECCION_CONTADORES = "CONTADORES-PROVEEDORES"; // cantidad de pedidos por proveedor
export const COLECCION_CONDICIONES = "CONDICIONES-PROVEEDORES"; // un documento por proveedor
export const COLECCION_CONFIGURACION = "CONFIGURACION-PROVEEDORES";

export const ESTADO_ORDEN = Object.freeze({
    EN_PREPARACION: "en-preparacion",
    ENVIADO: "enviado",
});

export const ETIQUETA_ESTADO_ORDEN = Object.freeze({
    [ESTADO_ORDEN.EN_PREPARACION]: "En preparación",
    [ESTADO_ORDEN.ENVIADO]: "Enviado",
});

export const COLECCION_MODALIDADES = "MODALIDADES-PROVEEDORES"; // cómo se compra cada producto, por proveedor

// Modalidades de compra: [singular, plural]
export const MODALIDADES = Object.freeze({
    unidad: ["unidad", "unidades"],
    caja: ["caja", "cajas"],
    bolsa: ["bolsa", "bolsas"],
    pack: ["pack", "packs"],
    bulto: ["bulto", "bultos"],
    estuche: ["estuche", "estuches"],
    kilogramo: ["kg", "kg"],
    metro: ["metro", "metros"],
    rollo: ["rollo", "rollos"],
    atado: ["atado", "atados"],
    juego: ["juego", "juegos"],
    centena: ["centena", "centenas"],
    millar: ["millar", "millares"],
});
export const PERSONALIZADA = "personalizada";

/** En qué se mide lo que trae cada presentación */
export const MEDIDAS = Object.freeze({
    unidad: ["unidad", "unidades"],
    kg: ["kg", "kg"],
    metro: ["metro", "metros"],
    litro: ["litro", "litros"],
});
export const PRECIO_POR = Object.freeze({ PRESENTACION: "presentacion", MEDIDA: "medida" });

export const ALICUOTAS_IVA = [21, 10.5, 27, 0];

/** Hasta que se configuran. Los valores reales se cargan desde la aplicación, nunca en el código. */
export const CONDICIONES_INICIALES = Object.freeze({
    descuento: 0,
    ivaIncluido: true,
    alicuotaIva: ALICUOTAS_IVA[0],
    presupuestoMinimo: null,
    presupuestoMaximo: null,
});

/** Hasta que se configuran. El contacto se carga desde la aplicación: el repositorio es público. */
export const ENVIOS_INICIALES = Object.freeze({
    medios: ["Expreso del Sol", "Expreso Luján", "Andreani", "Despacho propio"],
    direccion: "",
    telefono: "",
    correo: "",
});
