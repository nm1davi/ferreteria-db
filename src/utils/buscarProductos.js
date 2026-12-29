/** Búsqueda de productos como se los nombra en el mostrador: "allen 1/2", "prolongación 3/8", "2000001". */

const PALABRAS = /\d+-\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)*|[a-z]+-?\d+|[a-z]+/g;
const FRACCION_SEPARADA = /(\d+) +(\d+\/\d+)/g;

const normalizar = (texto) =>
    texto
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/(\d),(?=\d)/g, "$1.")
        .replace(/(\d) ?x ?(?=\d)/g, "$1 x "); // "6x40" es lo mismo que "6 x 40"

/** "Bocallaves" y "bocallave" → "bocallav"; "PH-2" → "ph2" */
const raiz = (palabra) => {
    if (/^[a-z]+-\d/.test(palabra)) return palabra.replace("-", "");
    return /^[a-z]{4,}$/.test(palabra) ? palabra.replace(/(es|os|as|s|o|a|e)$/, "") : palabra;
};

export const separar = (texto) => (normalizar(texto).match(PALABRAS) || []).map(raiz);

/** Las listas escriben 5 1/2" o 5-1/2": se indexan las dos formas */
const indexar = (texto) => [...separar(texto), ...separar(texto.replace(FRACCION_SEPARADA, "$1-$2"))];

const SIN_VALOR = new Set(["de", "del", "para", "p", "enc", "encastre", "con", "mm", "x", "la", "el", "en", "c"].map(raiz));

// Nombre del mostrador → cómo figura en las listas
const SINONIMOS = new Map(
    Object.entries({
        prolongacion: "extension",
        allen: "hexagonal punta",
        pata: "mandibula",
        salchicha: "adhesivo",
        silicona: "adhesivo",
        mecha: "broca",
        francesa: "ajustable",
        tubo: "bocallave",
        acodado: "l",
    }).map(([palabra, equivale]) => [raiz(palabra), separar(equivale)])
);

const MAXIMO_FAMILIAS = 12;
const MAXIMO_POR_FAMILIA = 60; // una lista sin títulos es una sola familia, con miles de productos

const coincide = (palabras, buscada) =>
    palabras.some((palabra) =>
        /^[a-z]{2,}$/.test(buscada) || /^\d{4,}/.test(buscada) ? palabra.startsWith(buscada) : palabra === buscada
    );

/**
 * Una palabra buscada son sus formas posibles, cada una con sus palabras. En las listas con lector propio
 * se usa el nombre que figura en ellas; en las demás no se sabe cuál usa el proveedor y sirve cualquiera.
 */
const formasDe = (palabra) => (SINONIMOS.has(palabra) ? [[palabra], SINONIMOS.get(palabra)] : [[palabra]]);
const algunaForma = (palabras, formas) => formas.some((forma) => forma.every((palabra) => coincide(palabras, palabra)));

/** Agrupa los productos por marca, familia y página, listos para buscar. */
export function prepararIndice(catalogos) {
    const familias = new Map();
    catalogos.forEach(({ catalogoId, marca, configurable = false, productos }) =>
        productos.forEach((producto) => {
            const { familia, grupo = "" } = producto;
            const clave = `${catalogoId}|${grupo}|${familia}|${producto.pagina}`;
            if (!familias.has(clave)) {
                familias.set(clave, {
                    clave,
                    catalogoId,
                    marca,
                    configurable,
                    familia: familia || grupo || marca,
                    pagina: producto.pagina,
                    palabras: indexar(`${familia} ${grupo}`),
                    productos: [],
                });
            }
            familias.get(clave).productos.push({
                ...producto,
                palabras: [
                    ...indexar(producto.descripcion),
                    producto.codigo,
                    ...(configurable ? indexar(producto.codigo) : []),
                ],
            });
        })
    );
    return [...familias.values()];
}

function buscarPalabras(indice, consulta) {
    const originales = separar(consulta).filter((palabra) => !SIN_VALOR.has(palabra));
    const buscadas = originales.flatMap((palabra) => SINONIMOS.get(palabra) || [palabra]);
    if (!buscadas.length) return [];
    const formasPropias = buscadas.map((palabra) => [[palabra]]);
    const formasLibres = originales.map(formasDe);

    const codigo = buscadas.find((palabra) => /^\d{6,}/.test(palabra));
    const pidioImpacto = originales.some((palabra) => /^(impact|aislad)/.test(palabra));
    const pidioJuego = originales.some((palabra) => /^(jueg|set|exhibidor)/.test(palabra));

    return indice
        .map((familia) => {
            const formas = familia.configurable ? formasLibres : formasPropias;
            const faltan = formas.filter((forma) => !algunaForma(familia.palabras, forma));
            const productos = faltan.length
                ? familia.productos.filter(({ palabras }) => faltan.every((forma) => algunaForma(palabras, forma)))
                : familia.productos;
            // Menor puntaje, más arriba: primero lo que coincide por título y es más simple
            const puntaje =
                (codigo && productos.some((producto) => producto.codigo.startsWith(codigo)) ? -1000 : 0) +
                faltan.length * 15 +
                familia.palabras.length / 3 +
                (!pidioJuego && /^(SET|JUEGO|EXHIB)/.test(familia.familia) ? 200 : 0) +
                (!pidioImpacto && /IMPACTO|AISLAD/.test(familia.familia) ? 20 : 0);
            return { ...familia, productos, puntaje };
        })
        .filter(({ productos }) => productos.length)
        .sort((a, b) => a.puntaje - b.puntaje);
}

/** @returns {{ familias: Array, hayMas: boolean }} */
export function buscarProductos(indice, consulta) {
    // "1 1/2" puede ser una medida (1-1/2") o dos (10 con encastre 1/2): se prueba en ese orden
    const unida = consulta.replace(FRACCION_SEPARADA, "$1-$2");
    let familias = buscarPalabras(indice, unida);
    if (!familias.length && unida !== consulta) familias = buscarPalabras(indice, consulta);
    const visibles = familias.slice(0, MAXIMO_FAMILIAS);
    return {
        familias: visibles.map((familia) => ({ ...familia, productos: familia.productos.slice(0, MAXIMO_POR_FAMILIA) })),
        hayMas: familias.length > MAXIMO_FAMILIAS || visibles.some(({ productos }) => productos.length > MAXIMO_POR_FAMILIA),
    };
}
