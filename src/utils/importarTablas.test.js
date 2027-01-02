/** @jest-environment node */
import { Blob } from "buffer";
import { strToU8, zipSync } from "fflate";
import { buscarProductos, prepararIndice } from "./buscarProductos";
import { desdoblar, evaluarLectura, interpretarTabla, leerPrecio, sugerirFormato } from "./interpretarTabla";
import { leerCsv, leerXlsx } from "./leerExcel";
import { tablaDePdf } from "./tablaDePdf";

// Todo ficticio: códigos, productos y precios inventados
const enFilas = (celdas, pagina = null) => celdas.map((fila) => ({ pagina, celdas: fila }));
const importar = (crudas, guardado) => {
    const { filas, desdoblada } = desdoblar(crudas);
    const formato = sugerirFormato(filas, { guardado, desdoblada });
    const resultado = interpretarTabla(filas, formato);
    return { formato, ...resultado, ...evaluarLectura(filas, formato, resultado, true) };
};

test.each([
    ["$ 1.234,50", ",", 123450],
    ["12.500", ",", 1250000],
    ["1,234.50", ".", 123450],
    [1234.5, ",", 123450],
    ["Consultar", ",", null],
    ["-", ",", null],
    [0, ",", null],
    ["1.234.50", ",", undefined],
    ["12.50", ",", undefined],
    ["#N/A", ",", undefined],
    [-5, ",", undefined],
])("precio %s con decimal %s", (celda, decimal, esperado) => expect(leerPrecio(celda, decimal)).toBe(esperado));

const LISTA = [
    ["DISTRIBUIDORA INVENTADA", "", "", ""],
    ["Código", "Descripción", "Medida", "Precio + IVA"],
    ["TORNILLOS", "", "", ""],
    ["A-1", "TORNILLO FIX", "6x40", "1.000,50"],
    ["A/1", "TORNILLO FIX", "6x50", "2.000,00"],
    ["PINTURAS", "", "", ""],
    ["0077", "LÁTEX BLANCO", "", "Consultar"],
];

test("reconoce columnas, títulos y productos", () => {
    const { formato, productos, rechazados, impedimento, avisos } = importar(enFilas(LISTA));
    expect(formato).toMatchObject({ columnas: ["codigo", "descripcion", "medida", "precio"], decimal: ",", sueltos: "titulo" });
    expect(productos).toEqual([
        { codigo: "A-1", familia: "TORNILLO FIX", descripcion: "6x40", precio: 100050, pagina: null, grupo: "TORNILLOS" },
        { codigo: "A/1", familia: "TORNILLO FIX", descripcion: "6x50", precio: 200000, pagina: null, grupo: "TORNILLOS" },
        { codigo: "0077", familia: "", descripcion: "LÁTEX BLANCO", precio: null, pagina: null, grupo: "PINTURAS" },
    ]);
    expect(rechazados).toEqual([]);
    expect(impedimento).toBeNull();
    expect(avisos.join()).toMatch(/sin IVA|con IVA incluido/);
});

test("rechaza con motivo lo que no puede leer con seguridad", () => {
    const { rechazados, productos } = importar(
        enFilas([
            ["Código", "Descripción", "Precio"],
            ...Array.from({ length: 60 }, (_, i) => [`B${100 + i}`, "Producto", `${i + 1},00`]),
            ["B100", "Otro con el mismo código", "9,00"],
            ["", "Sin código", "9,00"],
            ["C1", "Importado", "U$S 9,00"],
            ["C2", "Roto", "#REF!"],
            ["2030-02-01", "Código convertido en fecha", "9,00"],
        ])
    );
    expect(productos).toHaveLength(60);
    expect(rechazados.map(({ motivo }) => motivo)).toEqual([
        "Código repetido con otros datos: queda el primero",
        "No tiene código",
        "El precio está en dólares",
        "No se entiende el precio “#REF!”",
        "El código figura como una fecha",
    ]);
});

test("impide importar lo que no se entiende", () => {
    expect(importar(enFilas([["Hola", "Carta"]])).impedimento).toMatch(/Falta indicar/);
    const filas = enFilas([["Código", "Descripción", "Precio"], ...Array.from({ length: 10 }, (_, i) => [`B${i}0`, "P", i < 5 ? "1,00" : "1,2,3"])]);
    expect(importar(filas).impedimento).toMatch(/demasiados renglones/);
});

test("respeta el formato guardado solo si la estructura es la misma", () => {
    const guardado = {
        titulos: ["Código", "Descripción", "Mayorista", "Público"],
        columnas: ["codigo", "descripcion", "", "precio"],
        decimal: ",",
        sueltos: "ignorar",
    };
    const fila = ["X10", "Producto", "1,00", "2,00"];
    const igual = importar(enFilas([guardado.titulos, fila]), guardado);
    expect(igual.formato.estructuraDistinta).toBe(false);
    expect(igual.productos[0].precio).toBe(200);
    const distinta = importar(enFilas([["Código", "Descripción", "Precio", "Bulto"], fila]), guardado);
    expect(distinta.formato).toMatchObject({ estructuraDistinta: true, columnas: ["codigo", "descripcion", "precio", ""] });
});

test("lee xlsx: textos compartidos, ceros a la izquierda, dólares, fechas y hojas ocultas", async () => {
    const hoja = `<worksheet><cols><col min="1"/></cols><sheetData>
        <row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>A &amp; B</t></is></c></row>
        <row r="2"><c r="A2" s="1"><v>77</v></c><c r="B2"/><c r="C2" s="2"><v>9.5</v></c><c r="D2" s="3"><v>47515</v></c></row>
    </sheetData></worksheet>`;
    const bytes = zipSync(
        Object.fromEntries(
            Object.entries({
                "xl/workbook.xml": `<workbook><sheets><sheet name="Lista" r:id="r1"/><sheet name="No" state="hidden" r:id="r1"/></sheets></workbook>`,
                "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>`,
                "xl/sharedStrings.xml": `<sst><si><r><t>Có</t></r><r><t>digo</t></r></si></sst>`,
                "xl/styles.xml": `<styleSheet><numFmts><numFmt numFmtId="170" formatCode="00000"/><numFmt numFmtId="171" formatCode="[$USD] 0.00"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="170"/><xf numFmtId="171"/><xf numFmtId="14"/></cellXfs></styleSheet>`,
                "xl/worksheets/sheet1.xml": hoja,
                "xl/media/foto.jpg": "no se lee",
            }).map(([nombre, xml]) => [nombre, strToU8(xml)])
        )
    );
    expect(await leerXlsx(new Blob([bytes]))).toEqual([
        { nombre: "Lista", filas: [["Código", "", "A & B"], ["00077", "", "U$S 9.5", "2030-02-01"]] },
    ]);
});

test("lee csv con comillas y separador ;", () => {
    expect(leerCsv(strToU8('Código;Precio\r\n"A;1 ""x""";"1,50"\n'))).toEqual([["Código", "Precio"], ['A;1 "x"', "1,50"]]);
});

describe("PDF", () => {
    const texto = (str, x, y) => ({ str, width: str.length * 4, height: 8, transform: [8, 0, 0, 8, x, y] });
    const fila = (y, codigo, descripcion, precio, x = 40) => [
        texto(codigo, x, y),
        texto(descripcion, x + 50, y),
        texto(precio, x + 180, y),
    ];
    const renglon = (i) => [String(5000 + i), `PRODUCTO ${i}`, `${i + 1}00,00`];

    test("arma la tabla y une la descripción de dos renglones", () => {
        const items = Array.from({ length: 20 }, (_, i) => [
            ...fila(700 - i * 30, ...renglon(i)),
            texto("segunda parte", 90, 691 - i * 30),
        ]).flat();
        const { productos, impedimento } = importar(tablaDePdf([items]));
        expect(impedimento).toBeNull();
        expect(productos).toHaveLength(20);
        expect(productos[3]).toMatchObject({ codigo: "5003", descripcion: "PRODUCTO 3 segunda parte", precio: 40000 });
    });

    test("dos tablas lado a lado no mezclan descripciones", () => {
        const items = Array.from({ length: 20 }, (_, i) => [
            ...fila(700 - i * 12, ...renglon(i)),
            ...fila(700 - i * 12, ...renglon(i + 100), 320),
        ]).flat();
        const { productos } = importar(tablaDePdf([items]));
        expect(productos).toHaveLength(40);
        productos.forEach(({ codigo, descripcion }) => expect(descripcion).toBe(`PRODUCTO ${codigo - 5000}`));
    });

    test("no importa descripciones centradas alrededor del código", () => {
        const items = Array.from({ length: 20 }, (_, i) => [
            texto(String(5000 + i), 40, 700 - i * 30),
            texto("200,00", 220, 700 - i * 30),
            texto(`PRODUCTO ${i}`, 90, 704.5 - i * 30),
            texto("segunda parte", 90, 695.5 - i * 30),
        ]).flat();
        const conTexto = [...items, ...fila(60, "9000", "PRODUCTO SUELTO", "3,00")];
        expect(importar(tablaDePdf([conTexto])).impedimento).toMatch(/varios renglones/);
    });

    test("un texto sin precios no es una tabla", () => {
        expect(tablaDePdf([[texto("Estimado cliente", 40, 700), texto("Le escribimos", 40, 680)]])).toEqual([]);
    });
});

test("busca en listas agregadas por el nombre del proveedor o su sinónimo", () => {
    const { productos } = importar(enFilas(LISTA));
    const indice = prepararIndice([
        {
            catalogoId: "x",
            marca: "Inventada",
            configurable: true,
            productos: [...productos, { codigo: "M9", familia: "", descripcion: "MECHA WIDIA 8 MM", precio: 1, pagina: null }],
        },
    ]);
    const codigos = (consulta) =>
        buscarProductos(indice, consulta).familias.flatMap((familia) => familia.productos.map(({ codigo }) => codigo));
    expect(codigos("tornillo 6 x 40")).toEqual(["A-1"]);
    expect(codigos("tornillos 6x50")).toEqual(["A/1"]);
    expect(codigos("mecha 8")).toEqual(["M9"]);
    expect(codigos("0077")).toEqual(["0077"]);
    expect(codigos("a-1")).toContain("A-1");
});
