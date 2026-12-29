import { agruparPorMes, fechaDeOrden } from "./ordenes";

const orden = (id, iso) => {
    const fecha = new Date(iso);
    return { id, fechaCreacion: { toDate: () => fecha, toMillis: () => fecha.getTime() } };
};

test("agrupa por mes y año, primero lo más reciente", () => {
    const grupos = agruparPorMes([
        orden("a", "2029-11-05T12:00:00Z"),
        orden("b", "2030-01-10T12:00:00Z"),
        orden("c", "2030-01-20T12:00:00Z"),
    ]);
    expect(grupos.map(({ titulo, ordenes }) => [titulo, ordenes.map(({ id }) => id)])).toEqual([
        ["Enero 2030", ["c", "b"]],
        ["Noviembre 2029", ["a"]],
    ]);
});

test("usa la fecha de Argentina, no la del servidor", () => {
    const noche = orden("a", "2030-02-01T01:30:00Z"); // 22:30 del día anterior
    expect(fechaDeOrden(noche)).toBe("31/01/2030");
    expect(agruparPorMes([noche])[0].titulo).toBe("Enero 2030");
});

test("la fecha elegida al revisar manda sobre la de creación", () => {
    const orden1 = { ...orden("a", "2030-02-10T12:00:00Z"), fecha: "2030-01-31" };
    const orden2 = orden("b", "2030-02-05T12:00:00Z");
    expect(fechaDeOrden(orden1)).toBe("31/01/2030");
    expect(agruparPorMes([orden1, orden2]).map(({ titulo }) => titulo)).toEqual(["Febrero 2030", "Enero 2030"]);
});
