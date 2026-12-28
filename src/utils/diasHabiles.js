import {
    DIAS_HABILES_PARA_SEGUIMIENTO,
    ESTADO_PEDIDO,
    FERIADOS_AGREGADOS,
    FERIADOS_ANULADOS,
    FERIADOS_FIJOS,
    FERIADOS_SEGUN_PASCUA,
    FERIADOS_TRASLADABLES,
    ZONA_HORARIA,
} from "../constants/pedidos";

// Las fechas se manejan como texto "aaaa-mm-dd": no dependen de la zona horaria
// del dispositivo y se pueden comparar y ordenar directamente.

const DOMINGO = 0;

const aDate = (iso) => new Date(`${iso}T00:00:00Z`);
const aIso = (date) => date.toISOString().slice(0, 10);
const diaDeSemana = (iso) => aDate(iso).getUTCDay();

const sumarDias = (iso, dias) => {
    const date = aDate(iso);
    date.setUTCDate(date.getUTCDate() + dias);
    return aIso(date);
};

const formatoHoy = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONA_HORARIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
});

/** Fecha actual en Argentina, "aaaa-mm-dd" */
export const hoyArgentina = (ahora = new Date()) => {
    const partes = Object.fromEntries(formatoHoy.formatToParts(ahora).map(({ type, value }) => [type, value]));
    return `${partes.year}-${partes.month}-${partes.day}`;
};

/** "2026-12-28" → "28/12/2026" */
export const formatearFechaIso = (iso) => (iso ? iso.split("-").reverse().join("/") : "");

/** Domingo de Pascua (algoritmo de Meeus/Jones/Butcher) */
const domingoDePascua = (anio) => {
    const a = anio % 19;
    const b = Math.floor(anio / 100);
    const c = anio % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mes = Math.floor((h + l - 7 * m + 114) / 31);
    const dia = ((h + l - 7 * m + 114) % 31) + 1;
    return `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
};

// Días a mover según el día de la semana (0 = domingo)
const TRASLADO = { 2: -1, 3: -2, 4: 4, 5: 3 };
const trasladar = (iso) => sumarDias(iso, TRASLADO[diaDeSemana(iso)] ?? 0);

const feriadosPorAnio = new Map();

/** Conjunto de feriados de un año (se calcula una sola vez por año) */
export const feriadosDelAnio = (anio) => {
    if (!feriadosPorAnio.has(anio)) {
        const pascua = domingoDePascua(Number(anio));
        const feriados = new Set([
            ...FERIADOS_FIJOS.map((dia) => `${anio}-${dia}`),
            ...FERIADOS_TRASLADABLES.map((dia) => trasladar(`${anio}-${dia}`)),
            ...FERIADOS_SEGUN_PASCUA.map((dias) => sumarDias(pascua, dias)),
            ...FERIADOS_AGREGADOS,
        ]);
        FERIADOS_ANULADOS.forEach((dia) => feriados.delete(dia));
        feriadosPorAnio.set(anio, feriados);
    }
    return feriadosPorAnio.get(anio);
};

/** Lunes a sábado, sin feriados */
export const esDiaHabil = (iso) =>
    diaDeSemana(iso) !== DOMINGO && !feriadosDelAnio(iso.slice(0, 4)).has(iso);

/** Fecha en la que se cumplen `cantidad` días hábiles desde `iso` (que es el día cero) */
export const sumarDiasHabiles = (iso, cantidad) => {
    let fecha = iso;
    let restantes = cantidad;
    while (restantes > 0) {
        fecha = sumarDias(fecha, 1);
        if (esDiaHabil(fecha)) restantes -= 1;
    }
    return fecha;
};

export const calcularEstadoPedido = ({ fechaSalida, fechaLlegada }, hoy) => {
    if (fechaLlegada) return ESTADO_PEDIDO.RECIBIDO;
    return hoy >= sumarDiasHabiles(fechaSalida, DIAS_HABILES_PARA_SEGUIMIENTO)
        ? ESTADO_PEDIDO.REQUIERE_SEGUIMIENTO
        : ESTADO_PEDIDO.PENDIENTE;
};

/** Devuelve el mensaje de error o null si las fechas son válidas. La llegada es opcional. */
export const validarFechasPedido = ({ fechaSalida, fechaLlegada }, hoy) => {
    if (!fechaSalida || fechaSalida < "2000-01-01") return "Ingresá una fecha de salida válida";
    if (fechaSalida > hoy) return "La fecha de salida no puede ser futura";
    if (fechaLlegada && fechaLlegada < fechaSalida) return "La llegada no puede ser anterior a la salida";
    if (fechaLlegada && fechaLlegada > hoy) return "La fecha de llegada no puede ser futura";
    return null;
};
