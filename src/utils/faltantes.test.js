import { buscarYaAnotados } from "./faltantes";

// Productos inventados
const delCatalogo = (codigo, familia, descripcion, catalogoId = "x") => ({ codigo, familia, descripcion, catalogoId });
const aMano = (descripcion) => ({ codigo: null, familia: null, descripcion });

const LLAVE_10 = delCatalogo("2000001", "LLAVES INVENTADAS (MM)", "10 mm");

test.each([
    ["mismo código", LLAVE_10, LLAVE_10, true],
    ["otra medida de la misma familia", LLAVE_10, delCatalogo("2000002", "LLAVES INVENTADAS (MM)", "12 mm"), false],
    ["mismo código en otra marca", LLAVE_10, { ...LLAVE_10, catalogoId: "y" }, false],
    ["a mano contra catálogo", aMano("llave inventada 10"), LLAVE_10, true],
    ["a mano con otra medida", aMano("llave inventada 12"), LLAVE_10, false],
    ["a mano con mayúsculas y plural", aMano("Guantes de látex"), aMano("GUANTE DE LATEX"), true],
    ["una palabra igual", aMano("trapo"), aMano("Trapos"), true],
    ["una palabra suelta", aMano("llave"), LLAVE_10, false],
])("%s", (_, producto, anotado, esperado) => {
    expect(buscarYaAnotados(producto, [anotado]).length === 1).toBe(esperado);
});
