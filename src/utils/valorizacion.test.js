import {
    leerImporte,
    leerNumero,
    PRESUPUESTO,
    separarCantidad,
    textoCantidad,
    ubicarEnPresupuesto,
    valorizar,
} from "./valorizacion";

// Precios, descuentos y presupuestos inventados
const LINEAS = [
    { precio: 10000, cantidad: 2 },
    { precio: 333, cantidad: 2.5 },
    { precio: null, cantidad: 7 },
];

test("aplica el descuento y no vuelve a sumar el IVA incluido", () => {
    expect(valorizar(LINEAS, { descuento: 10, ivaIncluido: true })).toEqual({
        subtotal: 20833,
        descontado: 2083,
        iva: 0,
        total: 18750,
        sinPrecio: 1,
    });
});

test("suma el IVA después del descuento cuando no está incluido", () => {
    expect(valorizar([{ precio: 10000, cantidad: 1 }], { descuento: 50, ivaIncluido: false })).toMatchObject({
        iva: 1050,
        total: 6050,
    });
});

test("un pedido vacío vale cero", () => {
    expect(valorizar([], { descuento: 0, ivaIncluido: true })).toMatchObject({ total: 0, sinPrecio: 0 });
});

test.each([
    ["2,5", 2.5],
    ["2.5", 2.5],
    ["10", 10],
    ["", null],
    ["-1", null],
    ["dos", null],
])("cantidad %s", (texto, esperado) => expect(leerNumero(texto)).toBe(esperado));

test.each([
    ["1.234,50", 123450],
    ["$ 1.234", 123400],
    ["1234,5", 123450],
    ["12.50", 1250],
    ["", null],
    ["12,345", null],
])("importe %s", (texto, esperado) => expect(leerImporte(texto)).toBe(esperado));

test.each([
    ["2 cajas", 2, "cajas"],
    ["1,5kg", 1.5, "kg"],
    ["10", 10, ""],
    ["varias", null, ""],
    ["1/2 docena", null, ""],
    ["", null, ""],
])("cantidad orientativa %s", (texto, cantidad, unidad) => expect(separarCantidad(texto)).toEqual({ cantidad, unidad }));

test("las cantidades se muestran sin errores de decimales", () => expect(textoCantidad(0.1 + 0.2)).toBe("0,3"));

test("ubica el total en el presupuesto", () => {
    const rango = { presupuestoMinimo: 1000, presupuestoMaximo: 2000 };
    expect([999, 1000, 2000, 2001].map((total) => ubicarEnPresupuesto(total, rango))).toEqual([
        PRESUPUESTO.DEBAJO,
        PRESUPUESTO.DENTRO,
        PRESUPUESTO.DENTRO,
        PRESUPUESTO.ENCIMA,
    ]);
    expect(ubicarEnPresupuesto(5, { presupuestoMinimo: null, presupuestoMaximo: null })).toBeNull();
});
