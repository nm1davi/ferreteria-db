import { strFromU8, unzipSync } from "fflate";
import { crearExcelPedido } from "../services/pedidoExcelService";
import { nombreDeArchivo, pedidoComoTexto, prepararPedido } from "./exportarPedido";

const linea = (datos) => ({
    cantidad: 1,
    unidad: "",
    familia: null,
    descripcion: "",
    codigo: null,
    precio: null,
    observaciones: "",
    ...datos,
});
const orden = {
    proveedorNombre: "Fábrica & Cía. S.A.",
    fecha: "2030-03-05",
    despacho: "Andreani",
    condiciones: { descuento: 37, ivaIncluido: true },
    // En pantalla va primero lo último que se agregó
    lineas: [
        linea({ cantidad: 2.5, unidad: "metros", descripcion: "Cable <fino>", observaciones: "para Gómez" }),
        linea({ cantidad: 3, familia: "LLAVES", descripcion: "7/16", codigo: "0012", precio: 123450 }),
    ],
};
const contacto = { direccion: "", telefono: "", correo: "" };
const abrir = (pedido) =>
    Object.fromEntries(Object.entries(unzipSync(crearExcelPedido(pedido))).map(([ruta, datos]) => [ruta, strFromU8(datos)]));

test("sin precios por omisión, y nunca salen descuento ni observaciones", () => {
    const pedido = prepararPedido(orden, { contacto, conPrecios: false });
    const todo = JSON.stringify(pedido) + pedidoComoTexto(pedido) + Object.values(abrir(pedido)).join("");
    expect(todo).not.toMatch(/1\.?234|Gómez|descuento|Precio de lista/);
    expect(pedido.items.map(({ cantidad, detalle, medida }) => [cantidad, detalle, medida])).toEqual([
        ["3", "LLAVES", "7/16"],
        ["2,5 metros", "Cable <fino>", ""],
    ]);
});

test("Excel: códigos y medidas como texto, cantidades como número", () => {
    const partes = abrir(prepararPedido(orden, { contacto, conPrecios: true }));
    const hoja = partes["xl/worksheets/sheet1.xml"];
    const textos = [...partes["xl/sharedStrings.xml"].matchAll(/<t[^>]*>(.*?)<\/t>/g)].map(([, texto]) => texto);
    const celda = (ref) => {
        const [, atributos, valor] = hoja.match(new RegExp(`<c r="${ref}"([^>]*)><v>(.*?)</v>`));
        return atributos.includes('t="s"') ? textos[valor] : Number(valor);
    };
    expect(["A5", "B5", "C5", "D5", "E5"].map(celda)).toEqual([3, "LLAVES", "7/16", "0012", 1234.5]);
    expect(["A6", "B6"].map(celda)).toEqual(["2,5 metros", "Cable &lt;fino&gt;"]);
    expect(celda("B1")).toBe("Fábrica &amp; Cía. S.A.");
});

test("nombre del archivo sin caracteres problemáticos", () => {
    const pedido = prepararPedido(orden, { contacto, conPrecios: false });
    expect(nombreDeArchivo(pedido, "pdf")).toBe("Pedido-Fabrica-Cia-S-A-2030-03-05.pdf");
});
