// Cada catálogo guarda dentro sus listas de precios, y cada lista sus productos en partes
export const COLECCION_CATALOGOS = "CATALOGOS-PROVEEDORES";

// Un documento por producto gastaría la cuota gratuita: se guardan agrupados
export const PRODUCTOS_POR_PARTE = 400;

export const ARCHIVOS_DE_TABLA =
    ".pdf,.xlsx,.xlsm,.xls,.csv,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * Proveedores con un lector propio para su formato. A cualquier otro se le agregan listas desde la
 * aplicación, indicando qué es cada columna. El id es el mismo que usa la colección PROVEEDORES.
 * Los códigos se repiten entre marcas, por eso cada marca tiene su propio catálogo.
 */
export const PROVEEDORES_CON_CATALOGO = [
    {
        id: "MERCAR",
        nombre: "MERCAR",
        catalogos: [
            { id: "MERCAR__CROSSMASTER", marca: "Crossmaster" },
            { id: "MERCAR__DOWEN-PAGIO", marca: "Dowen Pagio" },
        ],
    },
];
