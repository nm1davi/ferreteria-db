import { mismaCompra, textoPrecioPor, textoUnidad } from "./compra";
import { prepararPedido } from "./exportarPedido";
import { idDeProducto } from "./ordenes";
import { importeLinea, valorizar } from "./valorizacion";

const compra = (modalidad, contenido, medida, precioPor) => ({ modalidad, nombre: null, contenido, medida, precioPor });

test.each([
    [2, 150000, compra("caja", 20, "kg", "medida"), 6000000, "cajas de 20 kg", "kg"],
    [3, 800000, compra("caja", 100, "unidad", "presentacion"), 2400000, "cajas de 100 unidades", "caja"],
    [2, 69500, compra("rollo", 25, "metro", "medida"), 3475000, "rollos de 25 metros", "metro"],
    [3, 482700, compra("centena", null, null, "presentacion"), 1448100, "centenas", "centena"],
    [1, 10000, compra("bolsa", 2.5, "kg", "medida"), 25000, "bolsa de 2,5 kg", "kg"],
    [1.5, 10000, compra("metro", null, null, "presentacion"), 15000, "metros", "metro"],
    [2, 10000, { ...compra("personalizada", 4, "litro", "medida"), nombre: "bidón" }, 80000, "bidón de 4 litros", "litro"],
])("%s a %s: %j", (cantidad, precio, modalidad, importe, unidad, por) => {
    const linea = { cantidad, precio, compra: modalidad };
    expect(importeLinea(linea)).toBe(importe);
    expect(textoUnidad(linea)).toBe(unidad);
    expect(textoPrecioPor(modalidad)).toBe(por);
});

test("sin modalidad todo sigue igual, y sin precio no suma", () => {
    expect(importeLinea({ cantidad: 2, precio: 100 })).toBe(200);
    expect(textoUnidad({ cantidad: 2, unidad: "cajas" })).toBe("cajas");
    expect(importeLinea({ cantidad: 2, precio: null, compra: compra("caja", 20, "kg", "medida") })).toBeNull();
});

test("descuento e IVA se calculan sobre el importe de la modalidad", () => {
    const lineas = [{ cantidad: 2, precio: 150000, compra: compra("caja", 20, "kg", "medida") }];
    expect(valorizar(lineas, { descuento: 10, ivaIncluido: false, alicuotaIva: 21 })).toMatchObject({
        subtotal: 6000000,
        neto: 5400000,
        total: 6534000,
    });
});

test("compara sin importar el orden de los campos", () => {
    const una = compra("caja", 20, "kg", "medida");
    expect(mismaCompra(una, Object.fromEntries(Object.entries(una).reverse()))).toBe(true);
    expect(mismaCompra(una, { ...una, contenido: 25 })).toBe(false);
    expect(mismaCompra(undefined, null)).toBe(true);
});

test("sale en los archivos con el código y el precio originales", () => {
    const orden = {
        proveedorNombre: "X",
        fecha: "2030-01-01",
        lineas: [{ cantidad: 2, familia: null, descripcion: "ELECTRODO", codigo: "0012", precio: 150000, compra: compra("caja", 20, "kg", "medida") }],
    };
    expect(prepararPedido(orden, { contacto: {}, conPrecios: true }).items[0]).toMatchObject({
        cantidad: "2 cajas de 20 kg",
        codigo: "0012",
        precio: expect.stringMatching(/1\.500,00 \/ kg$/),
        precioNumero: 1500,
        precioPor: "kg",
    });
    expect(JSON.stringify(prepararPedido(orden, { contacto: {}, conPrecios: false }))).not.toMatch(/1\.?500/);
});

test("signos distintos en el código son productos distintos", () => {
    expect(idDeProducto({ catalogoId: "X", codigo: "A-1" })).not.toBe(idDeProducto({ catalogoId: "X", codigo: "A/1" }));
});
