import {
    calcularEstadoPedido,
    esDiaHabil,
    feriadosDelAnio,
    formatearFechaIso,
    hoyArgentina,
    sumarDiasHabiles,
    validarFechasPedido,
} from "./diasHabiles";
import { ESTADO_PEDIDO } from "../constants/pedidos";

const estado = (fechaSalida, hoy, fechaLlegada = null) => calcularEstadoPedido({ fechaSalida, fechaLlegada }, hoy);

describe("días hábiles", () => {
    test("de lunes a sábado son hábiles y el domingo no", () => {
        expect(esDiaHabil("2026-09-07")).toBe(true); // lunes
        expect(esDiaHabil("2026-09-12")).toBe(true); // sábado
        expect(esDiaHabil("2026-09-13")).toBe(false); // domingo
    });

    test("feriados nacionales, móviles y de Mendoza de 2026", () => {
        [
            "2026-01-01", "2026-02-16", "2026-02-17", "2026-03-24", "2026-04-02", "2026-04-03",
            "2026-05-01", "2026-05-25", "2026-06-15", "2026-06-20", "2026-07-09", "2026-07-25",
            "2026-08-17", "2026-10-12", "2026-11-23", "2026-12-08", "2026-12-25",
        ].forEach((dia) => expect([dia, esDiaHabil(dia)]).toEqual([dia, false]));
        expect(feriadosDelAnio("2026").size).toBe(17);
    });

    test("un feriado trasladado se trabaja en su fecha original", () => {
        expect(esDiaHabil("2026-06-17")).toBe(true);
        expect(esDiaHabil("2026-11-20")).toBe(true);
    });

    test("la salida es el día cero", () => {
        expect(sumarDiasHabiles("2026-09-07", 4)).toBe("2026-09-11"); // lunes → viernes
        expect(sumarDiasHabiles("2026-09-10", 4)).toBe("2026-09-15"); // jueves → martes, saltea domingo
        expect(sumarDiasHabiles("2026-09-13", 4)).toBe("2026-09-17"); // salida en domingo
    });

    test("saltea feriados y cambia de año", () => {
        // jue 24/12: vie 25 feriado, sáb 26 (1), dom 27, lun 28 (2), mar 29 (3), mié 30 (4)
        expect(sumarDiasHabiles("2026-12-24", 4)).toBe("2026-12-30");
        // mié 30/12: jue 31 (1), vie 1 feriado, sáb 2 (2), dom 3, lun 4 (3), mar 5 (4)
        expect(sumarDiasHabiles("2026-12-30", 4)).toBe("2027-01-05");
    });
});

describe("estado del pedido", () => {
    test("pasa a requerir seguimiento al cumplirse el séptimo día hábil", () => {
        expect(estado("2026-09-07", "2026-09-07")).toBe(ESTADO_PEDIDO.PENDIENTE);
        expect(estado("2026-09-07", "2026-09-14")).toBe(ESTADO_PEDIDO.PENDIENTE); // sexto: no cuenta el domingo 13
        expect(estado("2026-09-07", "2026-09-15")).toBe(ESTADO_PEDIDO.REQUIERE_SEGUIMIENTO);
        // jue 24/12: no cuentan el vie 25 y el vie 1 (feriados) ni los domingos 27 y 3
        expect(estado("2026-12-24", "2027-01-02")).toBe(ESTADO_PEDIDO.PENDIENTE);
        expect(estado("2026-12-24", "2027-01-04")).toBe(ESTADO_PEDIDO.REQUIERE_SEGUIMIENTO);
        expect(estado("2026-09-07", "2026-10-30")).toBe(ESTADO_PEDIDO.REQUIERE_SEGUIMIENTO);
    });

    test("con llegada siempre es recibido", () => {
        expect(estado("2026-09-07", "2026-10-30", "2026-09-20")).toBe(ESTADO_PEDIDO.RECIBIDO);
    });
});

test("usa el día de Argentina aunque en UTC ya sea el siguiente", () => {
    expect(hoyArgentina(new Date("2026-12-29T02:59:00Z"))).toBe("2026-12-28");
    expect(hoyArgentina(new Date("2026-12-29T03:00:00Z"))).toBe("2026-12-29");
});

test("formatea sin correr el día", () => {
    expect(formatearFechaIso("2026-01-05")).toBe("05/01/2026");
    expect(formatearFechaIso(null)).toBe("");
});

test("validación de fechas", () => {
    const hoy = "2026-09-10";
    const validar = (fechaSalida, fechaLlegada) => validarFechasPedido({ fechaSalida, fechaLlegada }, hoy);
    expect(validar("2026-09-10", "")).toBeNull();
    expect(validar("2026-09-10", "2026-09-10")).toBeNull();
    expect(validar("", "")).toMatch(/salida válida/);
    expect(validar("0026-09-10", "")).toMatch(/salida válida/);
    expect(validar("2026-09-11", "")).toMatch(/futura/);
    expect(validar("2026-09-08", "2026-09-07")).toMatch(/anterior/);
    expect(validar("2026-09-08", "2026-09-11")).toMatch(/futura/);
});
