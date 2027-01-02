import { buscarProductos, prepararIndice } from "./buscarProductos";
import { compararListas } from "./compararListas";
import { interpretarLista } from "./leerListaPrecios";

// Todo ficticio: códigos, productos y precios inventados
const texto = (str, x, y) => ({ str, width: str.length * 4, transform: [1, 0, 0, 1, x, y] });
const TITULO = 98;
const MEDIDA = 105;

const PAGINA_1 = [
    texto("LISTA DE PRECIOS N° 03", 200, 800),
    texto("VIGENCIA: 05-02-2030", 200, 790),
    texto("LLAVES INVENTADAS", TITULO, 700),
    texto("1000001", 52, 690),
    texto('5 1/2" (140 mm)', MEDIDA, 690),
    texto("21", 303, 690),
    texto("$ 1.234,50", 360, 690),
    texto("1000002.5", 52, 680),
    texto("10 mm", MEDIDA, 680),
    texto("10,5", 300, 680),
    texto("$ -", 360, 680),
    texto("JUEGO FICTICIO", TITULO, 660),
    texto("Primer renglón", MEDIDA, 645),
    texto("1000003", 52, 640),
    texto("Segundo renglón", MEDIDA, 635),
    texto("$ 99,00", 360, 640),
];
const PAGINA_2 = [
    texto("1000004", 52, 700),
    texto("Continúa la familia", MEDIDA, 700),
    texto("$ 10,00", 360, 700),
    texto("1000001", 52, 690),
    texto("Repetido", MEDIDA, 690),
    texto("$ 5,00", 360, 690),
];

const leida = interpretarLista([PAGINA_1, PAGINA_2]);

test("lee número, vigencia, familias, medidas y precios en centavos", () => {
    expect(leida).toMatchObject({ numero: "03", vigencia: "2030-02-05", repetidos: ["1000001"] });
    expect(leida.productos).toEqual([
        { codigo: "1000001", familia: "LLAVES INVENTADAS", descripcion: '5 1/2" (140 mm)', precio: 123450, pagina: 1 },
        { codigo: "1000002.5", familia: "LLAVES INVENTADAS", descripcion: "10 mm", precio: null, pagina: 1 },
        {
            codigo: "1000003",
            familia: "JUEGO FICTICIO",
            descripcion: "Primer renglón\nSegundo renglón",
            precio: 9900,
            pagina: 1,
        },
        { codigo: "1000004", familia: "JUEGO FICTICIO", descripcion: "Continúa la familia", precio: 1000, pagina: 2 },
    ]);
});

test("un archivo que no es una lista no da productos", () => {
    expect(interpretarLista([[texto("Carta", 50, 700)]]).productos).toEqual([]);
    expect(interpretarLista([]).productos).toEqual([]);
});

test("compara contra la lista anterior", () => {
    const p = (codigo, precio) => ({ codigo, precio });
    const resultado = compararListas(
        [p("a", 100), p("b", 100), p("c", 100), p("d", null)],
        [p("a", 150), p("b", 80), p("d", 100), p("e", 100)]
    );
    expect(resultado).toMatchObject({ aumentos: 1, bajas: 1, agregados: 1, quitados: 1, pareceOtraMarca: false });
    expect(resultado.cambios.map(({ codigo, variacion }) => [codigo, Math.round(variacion)])).toEqual([
        ["a", 50],
        ["b", -20],
    ]);
    expect(compararListas([p("a", 1), p("b", 1)], [p("x", 1), p("y", 1)]).pareceOtraMarca).toBe(true);
});

describe("búsqueda", () => {
    const producto = (codigo, familia, descripcion) => ({ codigo, familia, descripcion, pagina: 1, precio: 100 });
    const indice = prepararIndice([
        {
            catalogoId: "x",
            marca: "Inventada",
            productos: [
                producto("2000001", 'BOCALLAVES HEXAGONALES - ENCASTRE 1/2"', "10 mm"),
                producto("2000002", 'BOCALLAVES HEXAGONALES - ENCASTRE 1/2"', '1-1/2"'),
                producto("2000003", 'BARRAS DE EXTENSIÓN - ENCASTRE 1/2"', "127 mm"),
                producto("2000004", "TABLERO", "2000001 - 2000003"),
            ],
        },
    ]);
    const codigos = (consulta) =>
        buscarProductos(indice, consulta).familias.flatMap(({ productos }) => productos.map(({ codigo }) => codigo));

    test.each([
        ["bocallave 10", ["2000001"]],
        ["BOCALLAVES 10mm 1/2", ["2000001"]],
        ["bocallave 10 1/2", ["2000001"]],
        ["bocallave 1 1/2", ["2000002"]],
        ["prolongación", ["2000003"]],
        ["2000001", ["2000001", "2000004"]],
        ["de", []],
        ["inexistente", []],
    ])("%s", (consulta, esperado) => expect(codigos(consulta)).toEqual(esperado));
});
