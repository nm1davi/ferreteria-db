// ==============================
// Firestore
// ==============================
export const COLECCION_PROVEEDORES = "PROVEEDORES";
export const COLECCION_PEDIDOS = "PEDIDOS-PROVEEDORES";

// ==============================
// Estados (se calculan con las fechas, no se guardan)
// ==============================
export const ESTADO_PEDIDO = Object.freeze({
    PENDIENTE: "pendiente",
    REQUIERE_SEGUIMIENTO: "requiere-seguimiento",
    RECIBIDO: "recibido",
});

export const ETIQUETA_ESTADO_PEDIDO = Object.freeze({
    [ESTADO_PEDIDO.PENDIENTE]: "Pendiente",
    [ESTADO_PEDIDO.REQUIERE_SEGUIMIENTO]: "Requiere seguimiento",
    [ESTADO_PEDIDO.RECIBIDO]: "Recibido",
});

// Días hábiles desde la salida (día cero) a partir de los cuales hay que consultar al proveedor
export const DIAS_HABILES_PARA_SEGUIMIENTO = 4;

export const ZONA_HORARIA = "America/Argentina/Mendoza";

// ==============================
// Feriados (Mendoza, Argentina)
// ==============================
// Todos los años en la misma fecha ("mm-dd")
export const FERIADOS_FIJOS = [
    "01-01", // Año Nuevo
    "03-24", // Día de la Memoria
    "04-02", // Malvinas
    "05-01", // Día del Trabajador
    "05-25", // Revolución de Mayo
    "06-20", // Paso a la Inmortalidad de Belgrano
    "07-09", // Independencia
    "07-25", // Santiago Apóstol, patrono de Mendoza
    "12-08", // Inmaculada Concepción
    "12-25", // Navidad
];

// Se trasladan al lunes: martes y miércoles al anterior, jueves y viernes al siguiente (Ley 27.399)
export const FERIADOS_TRASLADABLES = [
    "06-17", // Güemes
    "08-17", // San Martín
    "10-12", // Diversidad Cultural
    "11-20", // Soberanía Nacional
];

// Días respecto del Domingo de Pascua
export const FERIADOS_SEGUN_PASCUA = [
    -48, // Lunes de Carnaval
    -47, // Martes de Carnaval
    -2, // Viernes Santo
];

/**
 * Excepciones de años puntuales ("aaaa-mm-dd"): traslados por decreto o días en que la empresa cierra.
 *  - FERIADOS_AGREGADOS: días que NO se cuentan como hábiles.
 *  - FERIADOS_ANULADOS: feriados de las listas de arriba que ese año sí se trabajan.
 */
export const FERIADOS_AGREGADOS = [];
export const FERIADOS_ANULADOS = [];
