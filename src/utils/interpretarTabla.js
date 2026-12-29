/**
 * Convierte una tabla leída de un Excel, CSV o PDF en productos, según qué es cada columna.
 * Ante la duda no adivina: el renglón se rechaza, con su motivo, para que se vea antes de guardar.
 */
export const COLUMNA = Object.freeze({
    CODIGO: "codigo",
    DESCRIPCION: "descripcion",
    MEDIDA: "medida",
    GRUPO: "grupo",
    PRECIO: "precio",
});
export const SUELTOS = Object.freeze({ TITULO: "titulo", CONTINUA: "continua", IGNORAR: "ignorar" });

export const MAXIMO_PRODUCTOS = 25000;
const MAXIMO_RECHAZADOS = 0.1; // con más, el archivo no se está leyendo bien
const MAXIMO_SIN_DESCRIPCION = 0.02;
const LARGO_DESCRIPCION = 400;
const SIN_DESCRIPCION = "No tiene descripción";

const normalizar = (valor) =>
    String(valor)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
const limpiar = (valor) => String(valor ?? "").replace(/\s+/g, " ").trim();

const TITULOS = [
    [COLUMNA.CODIGO, /^(cod|sku|ref|art\b|articulo|n(ro|[°º])?\.? ?(de )?art|item)/],
    [COLUMNA.PRECIO, /preci|^lista|^p\.? ?(lista|unit|vta|venta)|importe|^neto|^costo|^valor|^\$/],
    [COLUMNA.DESCRIPCION, /descrip|detalle|producto|denominac|nombre|articulo/],
    [COLUMNA.MEDIDA, /medida|tamano|dimension/],
    [COLUMNA.GRUPO, /rubro|familia|linea|categor|grupo|marca/],
];
const EN_DOLARES = /(^|[^a-z])(u\$[sd]|us\$|usd|dolar(es)?)([^a-z]|$)/i;
const SIN_PRECIO = /^[\s$.,\-–—0]*$|consult|sin (precio|stock)|agotad|^s\/p$|a cotizar/i;
const FECHA = /^\d{4}-\d{2}-\d{2}$|^\d{1,2}\/\d{1,2}\/\d{2,4}$/;
const FORMATO_NUMERO = {
    ",": /^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,4})?$/,
    ".": /^(\d{1,3}(,\d{3})+|\d+)(\.\d{1,4})?$/,
};

const sinSigno = (celda) =>
    limpiar(celda)
        .replace(/^(\$|ars)\s*/i, "")
        .replace(/\s*(\$|\+ ?iva)$/i, "");

/** Centavos; null si no tiene precio; undefined si no se puede leer con seguridad */
export function leerPrecio(celda, decimal) {
    let numero = celda;
    if (typeof celda !== "number") {
        const texto = sinSigno(celda);
        if (SIN_PRECIO.test(texto)) return null;
        if (!FORMATO_NUMERO[decimal].test(texto)) return undefined;
        const miles = decimal === "," ? /\./g : /,/g;
        numero = Number(texto.replace(miles, "").replace(",", "."));
    }
    if (!(numero >= 0) || numero > 1e10) return undefined;
    return Math.round(numero * 100) || null;
}

/** "1.234,50" → ","; "1,234.50" → ".". Con solo "12.500" se toma el uso argentino: miles con punto. */
export function detectarDecimal(celdas) {
    const votos = { ",": 0, ".": 0 };
    celdas
        .filter((celda) => typeof celda !== "number")
        .map(sinSigno)
        .forEach((texto) => {
            const conComa = FORMATO_NUMERO[","].test(texto);
            const conPunto = FORMATO_NUMERO["."].test(texto);
            if (conComa !== conPunto) votos[conComa ? "," : "."] += 1;
            else if (conComa && /,\d{3}$/.test(texto)) votos["."] += 0.1;
        });
    return votos["."] > votos[","] ? "." : ",";
}

const pareceImporte = (celda) =>
    typeof celda === "number" ? celda > 0 : /^\$?\s*\d{1,3}([.,]?\d{3})*[.,]\d{1,4}$|^\$\s*\d/.test(limpiar(celda));

const rolDeTitulo = (titulo) => TITULOS.find(([, patron]) => patron.test(titulo))?.[0];

export const esEncabezado = (celdas) => {
    const roles = celdas.map((celda) => (typeof celda === "string" && celda.length < 40 ? rolDeTitulo(normalizar(celda)) : null));
    const conDatos = (celda) => pareceImporte(celda) || /^\S*\d{2,}\S*$/.test(limpiar(celda));
    return new Set(roles.filter(Boolean)).size >= 2 && !celdas.some(conDatos);
};

/** Títulos de las columnas según el primer encabezado; vacío si el archivo no trae */
export function leerTitulos(filas) {
    const encabezado = filas.find(({ celdas }) => esEncabezado(celdas));
    return encabezado ? encabezado.celdas.map(limpiar) : (filas[0]?.celdas ?? []).map(() => "");
}

const pareceCodigo = (celda) => /^[\w./-]*\d[\w./-]*$/.test(limpiar(celda));
const contarSi = (filas, i, prueba) => filas.filter(({ celdas }) => prueba(celdas[i])).length;

/** Qué hay en cada columna, para los archivos sin títulos */
const tiposDeColumna = (filas) =>
    (filas[0]?.celdas ?? []).map((_, i) => {
        const mitad = contarSi(filas, i, limpiar) / 2;
        if (contarSi(filas, i, pareceImporte) > mitad) return COLUMNA.PRECIO;
        return contarSi(filas, i, pareceCodigo) > mitad ? COLUMNA.CODIGO : COLUMNA.DESCRIPCION;
    });

/** Dos tablas iguales, una al lado de la otra: se leen como una sola, primero la izquierda de cada página */
export function desdoblar(filas) {
    const titulos = leerTitulos(filas).map(normalizar);
    const conTitulos = titulos.some(Boolean);
    const columnas = conTitulos ? titulos : tiposDeColumna(filas);
    const ancho = columnas.findIndex(
        (_, n) => n > 1 && columnas.length % n === 0 && columnas.every((columna, i) => columna === columnas[i % n])
    );
    const bloque = columnas.slice(0, ancho);
    const completa = conTitulos
        ? bloque.filter(Boolean).length > 1
        : bloque.includes(COLUMNA.CODIGO) && bloque.includes(COLUMNA.PRECIO);
    if (ancho < 0 || !completa) return { filas, desdoblada: false };

    const paginas = new Map();
    filas.forEach((fila) => paginas.set(fila.pagina, [...(paginas.get(fila.pagina) ?? []), fila]));
    const partes = Array.from({ length: columnas.length / ancho }, (_, i) => i * ancho);
    return {
        desdoblada: true,
        filas: [...paginas.values()].flatMap((dePagina) =>
            partes.flatMap((inicio) => dePagina.map((fila) => ({ ...fila, celdas: fila.celdas.slice(inicio, inicio + ancho) })))
        ),
    };
}

/**
 * Propone qué es cada columna. Con el formato guardado de la última vez, lo respeta si los títulos coinciden.
 * @returns {{ columnas, decimal, sueltos, estructuraDistinta }} `columnas`: un COLUMNA o "" por cada una
 */
export function sugerirFormato(filas, { guardado = null, desdoblada = false } = {}) {
    const cantidad = filas[0]?.celdas.length ?? 0;
    const titulos = leerTitulos(filas);
    const columnas = Array(cantidad).fill("");
    const deColumna = (i) => filas.map(({ celdas }) => celdas[i]).filter((celda) => limpiar(celda));

    const mismaEstructura =
        guardado?.titulos.length === cantidad &&
        guardado.titulos.every((titulo, i) => normalizar(titulo) === normalizar(titulos[i]));

    if (mismaEstructura) {
        guardado.columnas.forEach((rol, i) => (columnas[i] = rol));
    } else {
        titulos.forEach((titulo, i) => {
            const rol = titulo && rolDeTitulo(normalizar(titulo));
            if (rol && !columnas.includes(rol)) columnas[i] = rol;
        });
        const proponer = (rol, puntaje) => {
            if (columnas.includes(rol)) return;
            const candidatas = columnas
                .map((actual, i) => ({ i, puntos: actual ? 0 : puntaje(deColumna(i)) }))
                .sort((a, b) => b.puntos - a.puntos);
            if (candidatas[0]?.puntos > 0) columnas[candidatas[0].i] = rol;
        };
        const parte = (celdas, prueba) => (celdas.length > filas.length * 0.2 ? celdas.filter(prueba).length / celdas.length : 0);
        const alMenosLaMitad = (valor) => (valor >= 0.5 ? valor : 0);
        proponer(COLUMNA.PRECIO, (celdas) => alMenosLaMitad(parte(celdas, pareceImporte)));
        proponer(COLUMNA.CODIGO, (celdas) =>
            alMenosLaMitad(
                (parte(celdas, pareceCodigo) * new Set(celdas).size) / (celdas.length || 1)
            )
        );
        proponer(
            COLUMNA.DESCRIPCION,
            (celdas) => parte(celdas, (celda) => /[a-z]{3}/i.test(celda)) * (celdas.join("").length / (celdas.length || 1))
        );
    }

    const iPrecio = columnas.indexOf(COLUMNA.PRECIO);
    const decimal = mismaEstructura ? guardado.decimal : detectarDecimal(iPrecio < 0 ? [] : deColumna(iPrecio));
    let sueltos = desdoblada ? SUELTOS.IGNORAR : SUELTOS.TITULO;
    if (mismaEstructura) sueltos = guardado.sueltos;
    else if (!desdoblada) {
        const { renglonesSueltos } = interpretarTabla(filas, { columnas, decimal, sueltos: SUELTOS.IGNORAR });
        if (renglonesSueltos.filter(({ pegado }) => pegado).length > renglonesSueltos.length / 2) sueltos = SUELTOS.CONTINUA;
    }
    return { columnas, decimal, sueltos, estructuraDistinta: Boolean(guardado) && !mismaEstructura };
}

const esCodigo = (texto) => texto.length <= 30 && /\d/.test(texto) && texto.split(" ").length <= 3;

/** Lee un renglón. Devuelve { producto }, { rechazo }, { suelto } o nada si no aporta. */
function leerFila({ celdas }, indices, decimal) {
    const juntar = (rol) => indices[rol].map((i) => limpiar(celdas[i])).filter(Boolean).join(" ");
    const codigo = juntar(COLUMNA.CODIGO);
    const descripcion = juntar(COLUMNA.DESCRIPCION);
    const celdaPrecio = celdas[indices[COLUMNA.PRECIO][0]] ?? "";
    const textoPrecio = limpiar(celdaPrecio);
    const todo = celdas.map(limpiar).filter(Boolean).join(" ");

    if (!todo || esEncabezado(celdas)) return {};
    const precio = leerPrecio(celdaPrecio, decimal);
    const tieneImporte = typeof precio === "number";

    // Sin código ni importe es un título, una aclaración o la segunda parte de una descripción
    if (!tieneImporte && (!/\d/.test(codigo) || (codigo.length > 30 && !textoPrecio))) return { suelto: todo };
    if (!codigo) return { rechazo: "No tiene código" };
    if (celdas.some((celda) => EN_DOLARES.test(limpiar(celda)))) return { rechazo: "El precio está en dólares" };
    if (precio === undefined) return { rechazo: `No se entiende el precio “${textoPrecio.slice(0, 30)}”` };
    if (FECHA.test(codigo)) return { rechazo: "El código figura como una fecha" };
    if (!esCodigo(codigo) && !(tieneImporte && /^\S{1,30}$/.test(codigo))) return { rechazo: "El código no parece un código" };
    if (!descripcion) return { rechazo: SIN_DESCRIPCION };

    const medida = juntar(COLUMNA.MEDIDA);
    return {
        producto: {
            codigo,
            familia: medida ? descripcion.slice(0, LARGO_DESCRIPCION) : "",
            descripcion: (medida || descripcion).slice(0, LARGO_DESCRIPCION),
            precio,
            grupo: juntar(COLUMNA.GRUPO),
        },
    };
}

/**
 * @param filas [{ pagina, celdas, hoja? }]
 * @param formato { columnas, decimal, sueltos }
 * @returns {{ productos, rechazados: [{ motivo, texto, pagina }], renglonesSueltos: [{ texto, pegado }] }}
 */
export function interpretarTabla(filas, { columnas, decimal, sueltos }) {
    const indices = Object.fromEntries(
        Object.values(COLUMNA).map((rol) => [rol, columnas.flatMap((actual, i) => (actual === rol ? [i] : []))])
    );
    const productos = new Map();
    const rechazados = [];
    const renglonesSueltos = [];
    let titulo = "";
    let ultimo = null; // para sumarle el resto de su descripción
    let hoja = null;

    const encabezados = filas.flatMap(({ celdas }, i) => (esEncabezado(celdas) ? [i] : []));
    const inicio = encabezados.length === 1 ? encabezados[0] : 0; // arriba están los datos del proveedor

    filas.slice(inicio).forEach((fila, i) => {
        if (fila.hoja !== hoja) [hoja, titulo] = [fila.hoja, ""]; // un título no pasa a otra hoja
        const { producto, rechazo, suelto } = leerFila(fila, indices, decimal);
        const rechazar = (motivo) =>
            rechazados.push({ motivo, pagina: fila.pagina, texto: fila.celdas.map(limpiar).filter(Boolean).join(" · ").slice(0, 160) });

        if (suelto) {
            renglonesSueltos.push({ texto: suelto.slice(0, 120), pegado: fila.pegado });
            if (sueltos === SUELTOS.TITULO) titulo = suelto.slice(0, 150);
            if (sueltos === SUELTOS.CONTINUA && fila.pegado !== false && ultimo?.pagina === fila.pagina) {
                const campo = ultimo.familia ? "familia" : "descripcion";
                ultimo[campo] = `${ultimo[campo]} ${suelto}`.slice(0, LARGO_DESCRIPCION);
            }
        } else if (rechazo) {
            if (inicio + i > (encabezados[0] ?? -1)) rechazar(rechazo);
            ultimo = null;
        } else if (producto) {
            const { grupo, ...datos } = producto;
            const nuevo = { ...datos, pagina: fila.pagina, ...((grupo || titulo) && { grupo: grupo || titulo }) };
            const previo = productos.get(nuevo.codigo);
            if (!previo) productos.set(nuevo.codigo, nuevo);
            else if (previo.precio !== nuevo.precio || previo.descripcion !== nuevo.descripcion) {
                rechazar("Código repetido con otros datos: queda el primero");
            }
            ultimo = previo ? null : nuevo;
        }
    });
    return { productos: [...productos.values()], rechazados, renglonesSueltos };
}

/** Qué impide importar (`impedimento`) y qué conviene mirar (`avisos`) */
export function evaluarLectura(filas, { columnas }, { productos, rechazados }, ivaIncluido) {
    const titulos = leerTitulos(filas);
    const nombre = (i) => (titulos[i] ? `“${titulos[i]}”` : `la columna ${i + 1}`);
    const repetidas = [COLUMNA.CODIGO, COLUMNA.PRECIO].find((rol) => columnas.filter((actual) => actual === rol).length > 1);
    const falta = [
        [COLUMNA.CODIGO, "el código"],
        [COLUMNA.DESCRIPCION, "la descripción"],
        [COLUMNA.PRECIO, "el precio"],
    ].filter(([rol]) => !columnas.includes(rol));

    let impedimento = null;
    if (falta.length) impedimento = `Falta indicar qué columna es ${falta.map(([, texto]) => texto).join(", ")}.`;
    else if (repetidas) impedimento = `Hay más de una columna marcada como ${repetidas === COLUMNA.CODIGO ? "código" : "precio"}.`;
    else if (!productos.length) impedimento = "Con estas columnas no se reconoce ningún producto.";
    else if (!productos.some(({ precio }) => precio !== null)) impedimento = "Ningún producto tiene precio en esa columna.";
    else if (
        rechazados.filter(({ motivo, pagina }) => pagina && motivo === SIN_DESCRIPCION).length >
        Math.max(3, productos.length * MAXIMO_SIN_DESCRIPCION)
    ) {
        impedimento =
            "En este PDF hay descripciones de varios renglones que no se pueden unir a su código con seguridad. Pedile al proveedor la lista en Excel.";
    } else if (rechazados.length > (productos.length + rechazados.length) * MAXIMO_RECHAZADOS) {
        impedimento = "Hay demasiados renglones que no se entienden. Revisá las columnas; si están bien, este archivo no se puede importar.";
    } else if (productos.length > MAXIMO_PRODUCTOS) {
        impedimento = `Son más de ${MAXIMO_PRODUCTOS.toLocaleString("es-AR")} productos. Cargalo separado en varias listas.`;
    }

    const otrosPrecios = columnas.flatMap((rol, i) =>
        !rol && contarSi(filas, i, pareceImporte) > productos.length * 0.6 && !/cant|stock|bulto|iva|%/.test(normalizar(titulos[i]))
            ? [nombre(i)]
            : []
    );
    const precio = columnas.indexOf(COLUMNA.PRECIO);
    const tituloPrecio = normalizar(titulos[precio] ?? "");
    const diceSinIva = /(\+|sin|s\/|mas) ?iva|neto/.test(tituloPrecio);
    const diceConIva = /(con|c\/|incl?\w*\.?) ?iva|iva inc/.test(tituloPrecio);
    const avisos = [
        otrosPrecios.length > 0 && `También parecen precios: ${otrosPrecios.join(", ")}. Confirmá que elegiste el correcto.`,
        ((diceSinIva && ivaIncluido) || (diceConIva && !ivaIncluido)) &&
            `La columna ${nombre(precio)} no coincide con las condiciones, que dicen ${ivaIncluido ? "con IVA incluido" : "sin IVA"}. Se cambia en Condiciones.`,
    ].filter(Boolean);
    return { impedimento, avisos };
}
