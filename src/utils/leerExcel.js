import { strFromU8 } from "fflate";
import { leerZip } from "./leerZip";

/**
 * Lee planillas .xlsx y .csv como tablas de celdas. Cada celda es un texto o un número.
 * Solo toma valores: no ejecuta fórmulas ni macros.
 */
const MAXIMO_DESCOMPRIMIDO = 150 * 1024 * 1024;
export class PlanillaEnorme extends Error {}
const MAXIMO_COLUMNAS = 60;

const ENTIDADES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decodificar = (texto) =>
    texto
        .replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (original, hexa, decimal, nombre) => {
            if (nombre) return ENTIDADES[nombre] ?? original;
            return String.fromCodePoint(hexa ? parseInt(hexa, 16) : Number(decimal));
        })
        .replace(/_x000D_/g, "");

const atributo = (atributos, nombre) => {
    const valor = atributos.match(new RegExp(`(?:^|\\s)${nombre}="([^"]*)"`));
    return valor ? decodificar(valor[1]) : null;
};

/** Recorre los elementos `nombre` de un XML, con o sin prefijo: [{ atributos, contenido }] */
const elementos = (xml, nombre) =>
    [...xml.matchAll(new RegExp(`<(?:\\w+:)?${nombre}(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${nombre}>)`, "g"))].map(
        ([, atributos = "", contenido = ""]) => ({ atributos, contenido })
    );

const textoDe = (xml) =>
    elementos(xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, ""), "t")
        .map(({ contenido }) => decodificar(contenido))
        .join("");

const numeroDeColumna = (letras) => [...letras].reduce((n, letra) => n * 26 + letra.charCodeAt(0) - 64, 0) - 1;

/** Cómo se muestra un número según su formato, cuando eso cambia lo que significa */
function clasificarFormatos(estilos) {
    const propios = new Map(
        elementos(estilos, "numFmt").map(({ atributos }) => [
            atributo(atributos, "numFmtId"),
            atributo(atributos, "formatCode") ?? "",
        ])
    );
    const celdas = elementos(estilos, "cellXfs")[0]?.contenido ?? "";
    return elementos(celdas, "xf").map(({ atributos }) => {
        const id = atributo(atributos, "numFmtId") ?? "0";
        const formato = propios.get(id) ?? "";
        if (/US\$|U\$S|USD/i.test(formato)) return { dolares: true };
        if (/^0{2,}$/.test(formato)) return { ceros: formato.length };
        const n = Number(id);
        const sinLiterales = formato.replace(/"[^"]*"|\[[^\]]*\]|\\./g, "");
        if ((n >= 14 && n <= 22) || (n >= 45 && n <= 47) || /[dmyh]/i.test(sinLiterales)) return { fecha: true };
        return {};
    });
}

const aFecha = (dias) => new Date(Math.round((dias - 25569) * 86400000)).toISOString().slice(0, 10);

function leerCelda({ atributos, contenido }, compartidos, formatos) {
    const tipo = atributo(atributos, "t") ?? "n";
    if (tipo === "inlineStr") return textoDe(contenido);
    const valor = elementos(contenido, "v")[0]?.contenido;
    if (valor === undefined) return "";
    if (tipo === "s") return compartidos[Number(valor)] ?? "";
    if (tipo !== "n") return decodificar(valor); // texto, error (#N/A) o lógico
    const numero = Number(valor);
    if (!Number.isFinite(numero)) return decodificar(valor);
    const { dolares, ceros, fecha } = formatos[Number(atributo(atributos, "s") ?? 0)] ?? {};
    if (dolares) return `U$S ${numero}`;
    if (ceros) return String(numero).padStart(ceros, "0");
    if (fecha && numero > 0 && numero < 2958466) return aFecha(numero);
    return numero;
}

/** @returns [{ nombre, filas: [[celda]] }] las hojas visibles, en orden */
export async function leerXlsx(archivo) {
    let total = 0;
    const archivos = await leerZip(archivo, ({ nombre, tamanio }) => {
        if (!/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|styles\.xml|worksheets\/[^/]+\.xml)$/i.test(nombre)) {
            return false;
        }
        total += tamanio;
        if (total > MAXIMO_DESCOMPRIMIDO) throw new PlanillaEnorme();
        return true;
    });
    const leer = (nombre) => {
        const clave = Object.keys(archivos).find((archivo) => archivo.toLowerCase() === nombre.toLowerCase());
        return clave ? strFromU8(archivos[clave]) : "";
    };

    const compartidos = elementos(leer("xl/sharedStrings.xml"), "si").map(({ contenido }) => textoDe(contenido));
    const formatos = clasificarFormatos(leer("xl/styles.xml"));
    const destinos = new Map(
        elementos(leer("xl/_rels/workbook.xml.rels"), "Relationship").map(({ atributos }) => [
            atributo(atributos, "Id"),
            atributo(atributos, "Target"),
        ])
    );

    return elementos(leer("xl/workbook.xml"), "sheet")
        .filter(({ atributos }) => !/hidden/i.test(atributo(atributos, "state") ?? ""))
        .map(({ atributos }) => {
            const destino = destinos.get(atributos.match(/\w+:id="([^"]*)"/)?.[1]) ?? "";
            const xml = leer(destino.startsWith("/") ? destino.slice(1) : `xl/${destino}`);
            const filas = elementos(xml, "row").map(({ contenido }) => {
                const fila = [];
                elementos(contenido, "c").forEach((celda) => {
                    const referencia = atributo(celda.atributos, "r")?.match(/^[A-Z]+/)?.[0];
                    const columna = referencia ? numeroDeColumna(referencia) : fila.length;
                    if (columna < MAXIMO_COLUMNAS) fila[columna] = leerCelda(celda, compartidos, formatos);
                });
                return Array.from(fila, (celda) => celda ?? "");
            });
            return { nombre: atributo(atributos, "name") ?? "", filas };
        });
}

/** Texto separado por ; , o tabulaciones, con o sin comillas */
export function leerCsv(bytes) {
    let texto;
    try {
        texto = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
        texto = new TextDecoder("windows-1252").decode(bytes); // el que usa Excel en Windows
    }
    const primeras = texto.split("\n", 20).join("\n");
    const separador = [";", "\t", ","]
        .map((signo) => ({ signo, veces: primeras.split(signo).length }))
        .sort((a, b) => b.veces - a.veces)[0].signo;

    const filas = [];
    let fila = [];
    let celda = "";
    let entreComillas = false;
    for (let i = 0; i < texto.length; i++) {
        const letra = texto[i];
        if (entreComillas) {
            if (letra !== '"') celda += letra;
            else if (texto[i + 1] === '"') celda += texto[++i];
            else entreComillas = false;
        } else if (letra === '"' && !celda.trim()) {
            entreComillas = true;
            celda = "";
        } else if (letra === separador) {
            fila.push(celda);
            celda = "";
        } else if (letra === "\n") {
            filas.push([...fila, celda]);
            fila = [];
            celda = "";
        } else if (letra !== "\r") {
            celda += letra;
        }
    }
    if (celda || fila.length) filas.push([...fila, celda]);
    return filas.map((celdas) => celdas.slice(0, MAXIMO_COLUMNAS));
}
