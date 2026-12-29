import { esEncabezado } from "./interpretarTabla";

/**
 * Convierte el texto de un PDF en una tabla, a partir de la posición de cada texto.
 * Las columnas se deducen de los espacios verticales que quedan libres en los renglones con precio.
 */
const CON_FORMA_DE_PRECIO = /^(\$|u\$s|usd)?\s*\d[\d.,]*$/i;
const ESPACIO_MINIMO = 2; // puntos entre dos columnas
const EXCEPCIONES = 0.01; // renglones que pueden invadir la separación

/** Un texto con varios espacios seguidos suele traer más de una columna: se reparte según su posición */
function separarTextos({ str, transform, width, height }) {
    const [, giro, , , x, y] = transform;
    if (!str.trim() || Math.abs(giro) > 0.01) return [];
    const porLetra = width / str.length;
    return [...str.matchAll(/\S+(?: \S+)*/g)].map(({ 0: texto, index }) => ({
        texto,
        x: x + index * porLetra,
        fin: x + (index + texto.length) * porLetra,
        y,
        alto: height || Math.abs(transform[3]) || 8,
    }));
}

/** Agrupa por altura los textos de una página, de arriba hacia abajo */
function armarRenglones(items, pagina) {
    const renglones = [];
    items
        .flatMap(separarTextos)
        .sort((a, b) => b.y - a.y)
        .forEach((texto) => {
            const ultimo = renglones.at(-1);
            if (ultimo && ultimo.y - texto.y < Math.max(1.2, texto.alto * 0.35)) ultimo.textos.push(texto);
            else renglones.push({ pagina, y: texto.y, textos: [texto] });
        });
    renglones.forEach(({ textos }) => textos.sort((a, b) => a.x - b.x));
    return renglones;
}

/** Une los textos pegados entre sí, para no confundir el espacio entre palabras con una columna */
const unirCercanos = (textos) =>
    textos.reduce((tramos, { x, fin, alto }) => {
        const ultimo = tramos.at(-1);
        if (ultimo && x - ultimo.fin < alto * 0.4) ultimo.fin = Math.max(ultimo.fin, fin);
        else tramos.push({ x, fin });
        return tramos;
    }, []);

/** Posiciones que separan una columna de la siguiente */
function detectarCortes(renglones) {
    const conPrecio = renglones.filter(
        ({ textos }) => textos.length > 1 && textos.some(({ texto }) => CON_FORMA_DE_PRECIO.test(texto))
    );
    if (!conPrecio.length) return [];

    const ocupacion = [];
    conPrecio.forEach(({ textos }) =>
        unirCercanos(textos).forEach(({ x, fin }) => {
            for (let i = Math.max(0, Math.floor(x)); i <= fin; i++) ocupacion[i] = (ocupacion[i] ?? 0) + 1;
        })
    );
    const tolerancia = conPrecio.length * EXCEPCIONES;
    const cortes = [];
    let desde = null; // inicio del espacio libre
    let empezo = false;
    for (let i = 0; i < ocupacion.length; i++) {
        if ((ocupacion[i] ?? 0) > tolerancia) {
            if (empezo && desde !== null && i - desde >= ESPACIO_MINIMO) cortes.push((desde + i) / 2);
            empezo = true;
            desde = null;
        } else if (desde === null) {
            desde = i;
        }
    }
    return cortes;
}

const mediana = (valores) => [...valores].sort((a, b) => a - b)[Math.floor(valores.length / 2)];

/** Encabezados y pies: el mismo texto, salvo los números, en la misma altura de casi todas las páginas */
function repetidosEnPaginas(renglones, paginas) {
    if (paginas < 3) return new Set();
    const veces = new Map();
    const claveDe = ({ y, textos }) =>
        `${Math.round(y / 3)}|${textos.map(({ texto }) => texto).join(" ").replace(/\d+/g, "#")}`;
    renglones
        .filter(({ textos }) => !textos.some(({ texto }) => /\d[.,]\d{2}$/.test(texto)))
        .forEach((renglon) => veces.set(claveDe(renglon), [...(veces.get(claveDe(renglon)) ?? []), renglon]));
    return new Set([...veces.values()].filter((lista) => lista.length >= paginas * 0.6).flat());
}

/**
 * @param {Array<Array>} paginasPdf ítems de texto de pdf.js, por página
 * @returns [{ pagina, celdas, pegado }] `pegado`: más cerca del renglón anterior que lo habitual entre productos
 */
export function tablaDePdf(paginasPdf) {
    const renglones = paginasPdf.flatMap((items, i) => armarRenglones(items, i + 1));
    const cortes = detectarCortes(renglones);
    if (!cortes.length) return [];
    const deSobra = repetidosEnPaginas(renglones, paginasPdf.length);

    const filas = renglones.map(({ pagina, y, textos }, i) => {
        const celdas = Array(cortes.length + 1).fill("");
        const fines = [];
        textos.forEach(({ texto, x, fin }) => {
            const centro = (x + fin) / 2;
            const siguiente = cortes.findIndex((corte) => centro < corte);
            const columna = siguiente < 0 ? cortes.length : siguiente;
            // Algunos PDF traen las palabras partidas: solo se separa si hay lugar
            celdas[columna] += (celdas[columna] && x - fines[columna] > 0.8 ? " " : "") + texto;
            fines[columna] = fin;
        });
        const anterior = renglones[i - 1];
        return {
            pagina,
            celdas,
            distancia: anterior?.pagina === pagina ? anterior.y - y : Infinity,
            conPrecio: textos.length > 1 && textos.some(({ texto }) => CON_FORMA_DE_PRECIO.test(texto)),
        };
    });
    const habitual =
        mediana(
            filas.filter((fila, i) => fila.conPrecio && filas[i - 1]?.conPrecio).map(({ distancia }) => distancia)
        ) ?? Infinity;

    return filas
        .filter(({ celdas }, i) => !deSobra.has(renglones[i]) || esEncabezado(celdas))
        .map(({ pagina, celdas, distancia }) => ({ pagina, celdas, pegado: distancia < habitual * 0.75 }));
}
