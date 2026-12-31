import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { LOGO, MANROPE } from "../assets/pdf/marcaPedido";
import { formatearFechaIso } from "../utils/diasHabiles";

const EMPRESA = "DH Ferretería Industrial";
const WEB = "dhferreteriaindustrial.com.ar";

// Medidas en milímetros
const ANCHO = 210;
const ALTO = 297;
const MARGEN = 16;
const UTIL = ANCHO - MARGEN * 2;
const PIE = 21; // espacio reservado abajo de la tabla
const DERECHA = ANCHO - MARGEN;
const FRANJA = 122; // ancho de la franja con el proveedor
const FRANJA_Y = 49;
const FRANJA_ALTO = 25;
const DATOS = 150; // columna de la fecha y el despacho

const MARINO = "#000945";
const AZUL = "#087EA4";
const TEXTO = "#172B4D";
const GRIS = "#5A677E";
const CELESTE = "#B9C6DC";
const FRIO = "#F4F6F9";

const REEMPLAZOS = { "″": '"', "′": "'", "→": "-", "≥": ">=", "≤": "<=", "‐": "-", "‑": "-", "—": "–", "\t": " " };
const SIN_LETRA = /[^\u0020-\u007e\u00a0-\u017eΩμ–‘’“”•…⁄€∅−]/gu;

/** Lo que la tipografía no tiene se reemplaza, para que no salga un espacio vacío. */
const imprimible = (texto) =>
    String(texto)
        .replace(/[″′→≥≤‐‑—\t]/g, (letra) => REEMPLAZOS[letra])
        .replace(/[⅐-⅞]/g, (fraccion) => fraccion.normalize("NFKC"))
        .replace(/\p{Extended_Pictographic}\uFE0F?/gu, (simbolo) => (simbolo.charCodeAt(0) < 256 ? simbolo : ""))
        .replace(SIN_LETRA, "?");

const ESTILO_DE_COLUMNA = [
    { font: "Manrope800", textColor: MARINO },
    { font: "Manrope600", textColor: AZUL },
    {},
    { font: "Manrope600", textColor: MARINO },
    {},
];

/**
 * PDF de un pedido, con el diseño corporativo aprobado. La vista previa dibuja este mismo archivo.
 * @param {object} pedido lo que devuelve `prepararPedido`
 * @returns {ArrayBuffer}
 */
export function crearPdfPedido({ proveedor: nombre, fecha: fechaIso, despacho, contacto, conPrecios, items: crudos }) {
    const proveedor = imprimible(nombre);
    const fecha = formatearFechaIso(fechaIso);
    const items = crudos.map(({ cantidad, detalle, medida, codigo, precio }) => ({
        cantidad: imprimible(cantidad),
        detalle: imprimible(detalle),
        medida: imprimible(medida),
        codigo: imprimible(codigo),
        precio,
    }));
    const { direccion, telefono, correo } = contacto;

    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true, putOnlyUsedFonts: true });
    Object.entries(MANROPE).forEach(([peso, datos]) => {
        pdf.addFileToVFS(`Manrope-${peso}.ttf`, datos);
        pdf.addFont(`Manrope-${peso}.ttf`, `Manrope${peso}`, "normal");
    });

    const usar = (peso, tamanio) => {
        pdf.setFont(`Manrope${peso}`, "normal");
        pdf.setFontSize(tamanio);
    };
    const escribir = (texto, x, y, peso, tamanio, color, opciones) => {
        usar(peso, tamanio);
        pdf.setTextColor(color);
        pdf.text(texto, x, y, opciones);
    };
    const medir = (texto, peso, tamanio) => {
        usar(peso, tamanio);
        return pdf.getTextWidth(texto);
    };
    // El logotipo se dibuja con sus trazos originales: solo se escala, en proporción
    const dibujarLogo = (x, y, ancho) => {
        const puntos = 72 / 25.4;
        const escala = (ancho * puntos) / LOGO.w;
        const salida = pdf.internal.write;
        salida(
            "q",
            escala.toFixed(6),
            0,
            0,
            (-escala).toFixed(6),
            (x * puntos).toFixed(3),
            ((ALTO - y) * puntos).toFixed(3),
            "cm"
        );
        LOGO.p.forEach(([color, trazos]) => {
            salida([1, 3, 5].map((i) => (parseInt(color.slice(i, i + 2), 16) / 255).toFixed(4)).join(" ") + " rg");
            salida(trazos.map(([orden, puntosDelTrazo]) => `${puntosDelTrazo.join(" ")} ${orden}`.trim()).join("\n") + "\nf");
        });
        salida("Q");
    };

    /** Figura rellena con los lados inclinados a 60°, como el hexágono de la marca */
    const pintarFranja = (desde, hasta, y, alto, color, cortes = 2) => {
        const inclinacion = alto / Math.sqrt(3);
        pdf.setFillColor(color);
        pdf.lines(
            [[hasta - desde, 0], [inclinacion, alto], [desde - hasta - (cortes === 1 ? inclinacion : 0), 0]],
            desde,
            y,
            [1, 1],
            "F",
            true
        );
    };
    const dibujarFranja = (y, alto) => {
        pintarFranja(0, FRANJA, y, alto, MARINO, 1); // nace en el borde de la hoja
        pintarFranja(FRANJA + 4.2, FRANJA + 5.8, y, alto, AZUL);
    };

    /** Achica el texto lo necesario y, si aun así no entra, lo reparte en dos renglones */
    const ajustar = (texto, ancho, peso, tamanio, minimo) => {
        let actual = tamanio;
        while (actual > minimo && medir(texto, peso, actual) > ancho) actual -= 0.5;
        const repartir = () => {
            usar(peso, actual);
            return pdf.splitTextToSize(texto, ancho);
        };
        let renglones = repartir();
        while (renglones.length > 2 && actual > 5) {
            actual -= 0.5;
            renglones = repartir();
        }
        return { renglones, tamanio: actual };
    };

    // ---------- Cabecera de la primera página ----------
    dibujarLogo(MARGEN, 12, 82);
    dibujarFranja(FRANJA_Y, FRANJA_ALTO);
    escribir("Proveedor", MARGEN, FRANJA_Y + 7.6, 400, 8.4, CELESTE);
    const titulo = ajustar(proveedor, FRANJA - MARGEN - 2, 800, 24, 15);
    titulo.renglones.forEach((renglon, i) =>
        escribir(renglon, MARGEN - 0.3, FRANJA_Y + (titulo.renglones.length > 1 ? 14.4 + i * 6.4 : 18.6), 800, titulo.tamanio, "#FFFFFF")
    );
    escribir("Fecha", DATOS, FRANJA_Y + 4.4, 400, 8.2, GRIS);
    escribir(fecha, DATOS, FRANJA_Y + 9.8, 600, 11.2, MARINO);
    escribir("Despacho", DATOS, FRANJA_Y + 17.6, 400, 8.2, GRIS);
    const medio = ajustar(imprimible(despacho), DERECHA - DATOS, 600, 11.2, 9);
    medio.renglones.forEach((renglon, i) =>
        escribir(renglon, DATOS, FRANJA_Y + (medio.renglones.length > 1 ? 21.8 : 23) + i * 3.8, 600, medio.tamanio, MARINO)
    );

    // ---------- Tabla: columnas según el contenido; el detalle toma lo que queda ----------
    const RELLENO = 2.6;
    const anchoDe = (titulo, valores, peso, minimo, maximo) =>
        Math.min(
            maximo,
            Math.max(
                minimo,
                medir(titulo, 600, 9) + RELLENO * 2 + 0.6,
                ...valores.map((valor) => medir(valor, peso, 9) + RELLENO * 2 + 0.6)
            )
        );
    // Juegos y exhibidores: su contenido ocupa el ancho de dos columnas
    const esLargo = ({ medida }) => medida.length > 90;

    const titulos = ["Cant.", "Código", "Descripción", "Medida"];
    const anchos = [
        anchoDe("Cant.", items.map((i) => i.cantidad), 800, 17, 44),
        anchoDe("Código", items.map((i) => i.codigo), 600, 31, 44),
        0,
        0,
    ];
    if (conPrecios) {
        titulos.push("Precio de lista");
        anchos.push(anchoDe("Precio de lista", items.map((i) => i.precio), 400, 28, 46));
    }
    let libre = UTIL - anchos.reduce((suma, ancho) => suma + ancho, 0);
    const idealDetalle = anchoDe("Descripción", items.map((i) => i.detalle), 400, 45, 1e4);
    const hayMedidas = items.some(({ medida }) => medida);
    const idealMedida = anchoDe("Medida", items.filter((i) => !esLargo(i)).map((i) => i.medida), 600, hayMedidas ? 26 : 16, 1e4);
    if (idealDetalle + idealMedida > libre) {
        // Falta lugar: el código cede lo que no usa
        const justo = anchoDe("Código", items.map((i) => i.codigo), 600, 18, 44);
        libre += anchos[1] - justo;
        anchos[1] = justo;
    }
    if (idealDetalle + idealMedida <= libre) {
        // La medida toma el ancho del diseño, salvo que alguna de las dos necesite más
        anchos[3] = Math.max(idealMedida, Math.min(44, libre - idealDetalle));
    } else {
        const raizMedida = Math.sqrt(idealMedida);
        const proporcion = (libre * raizMedida) / (raizMedida + Math.sqrt(idealDetalle));
        anchos[3] = Math.min(idealMedida, Math.max(26, Math.min(libre - 45, proporcion)));
    }
    anchos[2] = libre - anchos[3];

    const alineacion = (columna) => ["center", "left", "left", "left", "right"][columna];
    autoTable(pdf, {
        startY: 80,
        margin: { left: MARGEN, right: MARGEN, top: 33, bottom: PIE },
        tableWidth: UTIL,
        head: [titulos],
        body: items.map((item) => [
            item.cantidad,
            item.codigo || "–",
            ...(esLargo(item)
                ? [{ content: `${item.detalle}\n${item.medida}`, colSpan: 2 }]
                : [item.detalle, item.medida || "–"]),
            ...(conPrecios ? [item.precio || "–"] : []),
        ]),
        theme: "plain",
        showHead: "everyPage",
        rowPageBreak: "avoid",
        styles: {
            font: "Manrope400",
            fontStyle: "normal",
            fontSize: 9,
            textColor: TEXTO,
            cellPadding: { top: 0.92, bottom: 0.92, left: RELLENO, right: RELLENO },
            valign: "top",
            overflow: "linebreak",
        },
        headStyles: {
            font: "Manrope600",
            fontStyle: "normal",
            fontSize: 8.6,
            textColor: MARINO,
            cellPadding: { top: 1.6, bottom: 1.8, left: RELLENO, right: RELLENO },
            lineWidth: { bottom: 0.6 },
            lineColor: MARINO,
        },
        alternateRowStyles: { fillColor: FRIO },
        columnStyles: Object.fromEntries(
            anchos.map((cellWidth, i) => [
                i,
                {
                    cellWidth,
                    halign: alineacion(i),
                    ...ESTILO_DE_COLUMNA[i],
                },
            ])
        ),
        didParseCell: ({ section, column, cell }) => {
            if (section === "head") cell.styles.halign = alineacion(column.index);
        },
    });

    // ---------- Cabecera de continuación y pie, con el total de páginas ya conocido ----------
    const paginas = pdf.getNumberOfPages();
    const datosDeContacto = [direccion, telefono, correo].filter(Boolean).map(imprimible);
    for (let pagina = 1; pagina <= paginas; pagina++) {
        pdf.setPage(pagina);
        if (pagina > 1) {
            dibujarFranja(0, 3);
            dibujarLogo(MARGEN, 9.5, 42);
            const { renglones, tamanio } = ajustar(proveedor, 118, 800, 13, 10);
            const inicio = renglones.length > 1 ? 13.5 : 17;
            renglones.forEach((renglon, i) =>
                escribir(renglon, DERECHA, inicio + i * 4.4, 800, tamanio, MARINO, { align: "right" })
            );
            const resumen = ajustar(`${fecha}  ·  ${imprimible(despacho)}`, 118, 400, 8.6, 7);
            escribir(resumen.renglones[0], DERECHA, 22, 400, resumen.tamanio, GRIS, { align: "right" });
        }
        // Los datos de contacto se reparten en el espacio que deja el número de página
        const largo = datosDeContacto.reduce((suma, dato) => suma + medir(dato, 400, 8.2), 0);
        const tamanioPie = largo > 136 ? (8.2 * 136) / largo : 8.2;
        const separacion = Math.min(16, (146 - Math.min(largo, 136)) / Math.max(1, datosDeContacto.length - 1));
        datosDeContacto.reduce((x, dato) => {
            escribir(dato, x, ALTO - 12, 400, tamanioPie, GRIS);
            return x + medir(dato, 400, tamanioPie) + separacion;
        }, MARGEN);
        escribir(WEB, MARGEN, ALTO - 7.4, 600, 8.2, AZUL);
        pdf.link(MARGEN, ALTO - 10.4, medir(WEB, 600, 8.2), 4, { url: `https://${WEB}` });
        escribir(`Página ${pagina} de ${paginas}`, DERECHA, ALTO - 7.4, 600, 8.2, MARINO, { align: "right" });
        pdf.setFillColor(MARINO);
        pdf.rect(0, ALTO - 3, ANCHO, 3, "F");
    }
    pdf.setProperties({ title: `Pedido a ${proveedor} ${fecha}`, author: EMPRESA });
    pdf.setLanguage("es-AR");
    return pdf.output("arraybuffer");
}
