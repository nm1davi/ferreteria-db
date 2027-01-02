/**
 * Interpreta una lista de precios en PDF con columnas Código | Descripción | IVA | Precio,
 * donde cada familia de productos lleva un título y debajo sus medidas (formato de Crossmaster
 * y Dowen Pagio). Trabaja con la posición de cada texto en la página.
 */
const CODIGO = /^\d{6,7}(\.\d+)?$/;
const PRECIO = /^\$?([\d.]+,\d{2})$/;
const ALICUOTA = /^(10,5|21|27)$/; // la columna de IVA queda pegada a la descripción
const PIE = /^\d{1,2} de [a-z]+ de \d{4}$/i;
const MESES = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(" ");

// Límites de las columnas, en puntos desde el borde izquierdo
const INICIO_IVA = 295;
const FIN_DESCRIPCION = 302;
const INICIO_PRECIO = 330;
const FIN_PRECIO = 430;
const MISMA_LINEA = 1.2;

const aTexto = ({ str, transform, width }) => ({
    texto: str,
    x: transform[4],
    y: transform[5],
    fin: transform[4] + width,
});

/** Títulos y medidas comparten columna: se distinguen por la sangría, que varía según la lista. */
function detectarSangrias(paginas) {
    const cantidad = new Map();
    paginas.flat().forEach(({ x }) => {
        if (x <= 95 || x >= 140) return;
        const posicion = Math.round(x);
        cantidad.set(posicion, (cantidad.get(posicion) || 0) + 1);
    });
    const sangrias = [...cantidad].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([x]) => x);
    return sangrias.sort((a, b) => a - b);
}

/** Une los textos de cada renglón de la columna de descripción, de arriba hacia abajo */
function armarRenglones(textos) {
    const renglones = [];
    [...textos]
        .sort((a, b) => b.y - a.y)
        .forEach((t) => {
            const renglon = renglones.find(({ y }) => Math.abs(y - t.y) < MISMA_LINEA);
            if (renglon) renglon.textos.push(t);
            else renglones.push({ y: t.y, textos: [t] });
        });

    return renglones.map(({ y, textos: partes }) => {
        partes.sort((a, b) => a.x - b.x);
        const texto = partes.reduce(
            (unido, parte, i) => unido + (i && parte.x - partes[i - 1].fin > 1 ? " " : "") + parte.texto,
            ""
        );
        return { y, x: partes[0].x, texto: texto.replace(/\s+/g, " ").trim() };
    });
}

/** El código más cercano en vertical es el dueño del renglón */
const esDe = (codigo, codigos, y) =>
    codigos.every((otro) => otro === codigo || Math.abs(otro.y - y) >= Math.abs(codigo.y - y));

const aCentavos = (texto) => Math.round(Number(texto.replace(/\./g, "").replace(",", ".")) * 100);

function leerPagina(textos, [sangriaTitulo, sangriaMedida], familiaAnterior) {
    const codigos = textos.filter(({ texto, x }) => CODIGO.test(texto.trim()) && x < sangriaTitulo - 6);
    const precios = textos.filter(({ x }) => x > INICIO_PRECIO && x < FIN_PRECIO);
    const renglones = armarRenglones(
        textos.filter(
            ({ x, texto }) =>
                x >= sangriaTitulo - 2.5 && x < FIN_DESCRIPCION && !(x > INICIO_IVA && ALICUOTA.test(texto.trim()))
        )
    ).filter(({ texto }) => !PIE.test(texto));

    const mitad = (sangriaTitulo + sangriaMedida) / 2;
    const titulos = renglones.filter(({ x }) => x < mitad);
    const medidas = renglones.filter(({ x }) => x >= mitad);

    let familia = familiaAnterior; // una familia puede seguir en la página siguiente
    const productos = [...codigos]
        .sort((a, b) => b.y - a.y)
        .map((codigo) => {
            const arriba = titulos.filter(({ y }) => y > codigo.y).at(-1);
            const abajo = titulos.find(({ y }) => y < codigo.y);
            if (arriba) familia = arriba.texto;
            const enFamilia = ({ y }) => (!arriba || y < arriba.y) && (!abajo || y > abajo.y);
            const vecinos = codigos.filter(enFamilia);

            const precio = precios
                .filter(({ y }) => Math.abs(y - codigo.y) < 7 && esDe(codigo, codigos, y))
                .sort((a, b) => a.x - b.x)
                .map(({ texto }) => texto)
                .join("")
                .replace(/\s/g, "")
                .match(PRECIO);

            return {
                codigo: codigo.texto.trim(),
                familia,
                descripcion: medidas
                    .filter((renglon) => enFamilia(renglon) && esDe(codigo, vecinos, renglon.y))
                    .map(({ texto }) => texto)
                    .join("\n"),
                precio: precio ? aCentavos(precio[1]) : null, // en centavos, IVA incluido
            };
        });

    return { productos, familia };
}

/** "VIGENCIA: 01-10-2026" o "a partir del 01 de Octubre de 2026" → "2026-10-01" */
function leerVigencia(texto) {
    const corta = texto.match(/VIGENCIA:?\s*(\d{1,2})[-/](\d{1,2})[-/](\d{4})/i);
    if (corta) return `${corta[3]}-${corta[2].padStart(2, "0")}-${corta[1].padStart(2, "0")}`;
    const larga = texto.match(/a partir del\s+(\d{1,2}) de ([a-z]+) de (\d{4})/i);
    const mes = larga ? MESES.indexOf(larga[2].toLowerCase()) + 1 : 0;
    return mes ? `${larga[3]}-${String(mes).padStart(2, "0")}-${larga[1].padStart(2, "0")}` : null;
}

/**
 * @param {Array<Array>} paginasPdf ítems de texto de pdf.js, por página
 * @returns {{ numero, vigencia, productos, repetidos }}
 */
export function interpretarLista(paginasPdf) {
    const paginas = paginasPdf.map((items) => items.filter(({ str }) => str.trim()).map(aTexto));
    const sangrias = detectarSangrias(paginas);
    if (sangrias.length < 2) return { numero: null, vigencia: null, productos: [], repetidos: [] };

    let familia = "";
    const leidos = paginas.flatMap((textos, i) => {
        const pagina = leerPagina(textos, sangrias, familia);
        familia = pagina.familia;
        return pagina.productos.map((producto) => ({ ...producto, pagina: i + 1 }));
    });

    const porCodigo = new Map();
    const repetidos = new Set();
    leidos.forEach((producto) => {
        if (porCodigo.has(producto.codigo)) repetidos.add(producto.codigo);
        else porCodigo.set(producto.codigo, producto);
    });

    const portada = (paginas[0] || []).map(({ texto }) => texto).join(" ").replace(/\s+/g, " ");
    return {
        numero: portada.match(/LISTA DE PRECIOS N\s*[°º]?\s*(\d+)/i)?.[1] ?? null,
        vigencia: leerVigencia(portada),
        productos: [...porCodigo.values()],
        repetidos: [...repetidos],
    };
}
