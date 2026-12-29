import {
    arrayUnion,
    collection,
    deleteField,
    doc,
    increment,
    onSnapshot,
    query,
    runTransaction,
    serverTimestamp,
    Timestamp,
    updateDoc,
    where,
} from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import { COLECCION_FALTANTES, ESTADO_FALTANTE } from "../constants/faltantes";
import {
    COLECCION_CONDICIONES,
    COLECCION_CONTADORES,
    COLECCION_ORDENES,
    CONDICIONES_INICIALES,
    ESTADO_ORDEN,
} from "../constants/ordenes";
import { COLECCION_PEDIDOS } from "../constants/pedidos";
import { formatearFechaIso, hoyArgentina } from "../utils/diasHabiles";
import { fechaDeOrden } from "../utils/ordenes";
import { redondearCantidad } from "../utils/valorizacion";

const ordenesRef = () => collection(db, COLECCION_ORDENES);
const ordenRef = (id) => doc(db, COLECCION_ORDENES, id);
const faltanteRef = (id) => doc(db, COLECCION_FALTANTES, id);

/** Error con un mensaje para mostrar tal cual */
class ErrorDePedido extends Error {}
export const mensajeDeError = (error, generico) => (error instanceof ErrorDePedido ? error.message : generico);

const quienYCuando = () => ({ actualizadoPor: auth.currentUser.email, fechaActualizacion: serverTimestamp() });

/**
 * Las líneas se guardan por ID para que cada cambio toque solo su línea: así dos personas
 * pueden completar el mismo pedido a la vez. En pantalla, primero la última agregada.
 */
const aLineas = (mapa) =>
    Object.entries(mapa ?? {})
        .map(([id, linea]) => ({ ...linea, id }))
        // Sin descripción: alguien cambió la cantidad justo cuando otro la quitaba
        .filter(({ descripcion, cantidad }) => descripcion && cantidad > 0)
        .sort((a, b) => b.orden - a.orden);

/** Un pedido enviado se muestra siempre con lo que quedó congelado al enviarlo. */
function aOrden(d) {
    const { lineas, condiciones, envio, ...datos } = d.data();
    const enviado = datos.estado === ESTADO_ORDEN.ENVIADO;
    return {
        ...datos,
        id: d.id,
        envio,
        lineas: aLineas(enviado ? envio.lineas : lineas),
        condiciones: enviado ? envio.condiciones : condiciones,
        despacho: (enviado ? envio.despacho : datos.despacho) ?? "",
        sinGuardar: d.metadata.hasPendingWrites,
    };
}

/** Escucha los pedidos de un proveedor. */
export const suscribirOrdenes = (proveedorId, alCambiar, alFallar) =>
    onSnapshot(
        query(ordenesRef(), where("proveedorId", "==", proveedorId)),
        (snap) => alCambiar(snap.docs.map(aOrden)),
        alFallar
    );

const contadorRef = () => doc(db, COLECCION_CONTADORES, "pedidos");
/** Suma o resta al total del proveedor. Así el índice no necesita leer todos los pedidos. */
const contarOrden = (transaccion, proveedorId, diferencia) =>
    transaccion.set(contadorRef(), { totales: { [proveedorId]: increment(diferencia) } }, { merge: true });

/** Los primeros pedidos tenían número y no están en el contador: se cuentan aparte. */
const esNumerada = ({ numero }) => Boolean(numero);

const cantidadPorProveedor = (snap) => {
    const cantidades = {};
    snap.docs.forEach((d) => {
        const { proveedorId } = d.data();
        cantidades[proveedorId] = (cantidades[proveedorId] ?? 0) + 1;
    });
    return cantidades;
};

/** Escucha cuántos pedidos tiene cada proveedor: { totales, enPreparacion }, ambos por ID de proveedor. */
export function suscribirCantidades(alCambiar, alFallar) {
    const partes = {};
    const recibir = (parte, leer) => (snap) => {
        partes[parte] = leer(snap);
        const { contadas, numeradas, enPreparacion } = partes;
        if (!contadas || !numeradas || !enPreparacion) return;
        const totales = { ...contadas };
        Object.entries(numeradas).forEach(([id, cantidad]) => {
            totales[id] = (totales[id] ?? 0) + cantidad;
        });
        alCambiar({ totales, enPreparacion });
    };
    const cancelar = [
        onSnapshot(contadorRef(), recibir("contadas", (d) => d.data()?.totales ?? {}), alFallar),
        onSnapshot(
            query(ordenesRef(), where("numero", ">", "")),
            recibir("numeradas", cantidadPorProveedor),
            alFallar
        ),
        onSnapshot(
            query(ordenesRef(), where("estado", "==", ESTADO_ORDEN.EN_PREPARACION)),
            recibir("enPreparacion", cantidadPorProveedor),
            alFallar
        ),
    ];
    return () => cancelar.forEach((f) => f());
}

/** Escucha un pedido; `null` si no existe. */
export const suscribirOrden = (id, alCambiar, alFallar) =>
    onSnapshot(
        ordenRef(id),
        { includeMetadataChanges: true }, // para mostrar cuándo quedó guardado
        (d) => {
            if (d.exists()) alCambiar(aOrden(d));
            else if (!d.metadata.fromCache) alCambiar(null);
        },
        alFallar
    );

/** Crea un pedido con las condiciones actuales del proveedor. Devuelve su ID. */
export const crearOrden = (proveedor) => {
    const ref = doc(ordenesRef());
    return runTransaction(db, async (transaccion) => {
        const condiciones = await transaccion.get(doc(db, COLECCION_CONDICIONES, proveedor.id));
        const { descuento, ivaIncluido } = condiciones.data() ?? CONDICIONES_INICIALES;
        transaccion.set(ref, {
            proveedorId: proveedor.id,
            proveedorNombre: proveedor.nombre,
            estado: ESTADO_ORDEN.EN_PREPARACION,
            condiciones: { descuento, ivaIncluido },
            despacho: "",
            lineas: {},
            envio: null,
            movimientos: [],
            creadoPor: auth.currentUser.email,
            fechaCreacion: serverTimestamp(),
            ...quienYCuando(),
        });
        contarOrden(transaccion, proveedor.id, 1);
        return ref.id;
    });
};

// ==============================
// Líneas (guardado automático)
// ==============================

// Un código puede traer cualquier signo: se escribe con su número para no confundir "A-1" con "A/1"
const idDeProducto = ({ catalogoId, codigo }) =>
    `${catalogoId}_${codigo.replace(/[^\w.]/g, (signo) => `_${signo.charCodeAt(0)}_`)}`.replace(/\W/g, "_");
const idNuevo = () => doc(ordenesRef()).id;

/** { cantidad: 2 } → { "lineas.ID.cantidad": 2 } */
const enLinea = (lineaId, campos) =>
    Object.fromEntries(Object.entries(campos).map(([campo, valor]) => [`lineas.${lineaId}.${campo}`, valor]));

const actualizar = (id, cambios) => updateDoc(ordenRef(id), { ...cambios, ...quienYCuando() });

/** Datos del producto que quedan en la línea, con el precio de lista de ese momento */
const datosDeProducto = ({ catalogoId, marca, codigo, familia, descripcion, precio }) => ({
    catalogoId: catalogoId ?? null,
    marca: marca ?? null,
    codigo: codigo ?? null,
    familia: familia ?? null,
    descripcion,
    precio: precio ?? null,
});

/** Un toque sobre un producto del catálogo: suma uno a su línea o la crea. */
export function sumarProducto(orden, producto) {
    const id = idDeProducto(producto);
    if (orden.lineas.some((linea) => linea.id === id)) return cambiarCantidadEn(orden, id, 1);
    return actualizar(
        orden.id,
        enLinea(id, {
            ...datosDeProducto(producto),
            cantidad: increment(1), // dos toques seguidos suman dos
            unidad: "",
            observaciones: "",
            precioManual: false,
            faltantes: [],
            orden: Date.now(),
        })
    );
}

export const agregarAMano = (orden, { descripcion, ...datos }) =>
    actualizar(
        orden.id,
        enLinea(idNuevo(), {
            ...datosDeProducto({ descripcion }),
            ...datos,
            precioManual: datos.precio !== null,
            faltantes: [],
            orden: Date.now(),
        })
    );

export const cambiarCantidadEn = (orden, lineaId, diferencia) =>
    actualizar(orden.id, enLinea(lineaId, { cantidad: increment(diferencia) }));

export const actualizarLinea = (orden, lineaId, campos) => actualizar(orden.id, enLinea(lineaId, campos));

export const actualizarCondiciones = (orden, { descuento, ivaIncluido }) =>
    actualizar(orden.id, { "condiciones.descuento": descuento, "condiciones.ivaIncluido": ivaIncluido });

export const actualizarDespacho = (orden, despacho) => actualizar(orden.id, { despacho });

/** @param cambios [{ id, precio }] líneas cuyo precio de lista cambió */
export const actualizarPrecios = (orden, cambios) =>
    actualizar(orden.id, Object.assign({}, ...cambios.map(({ id, precio }) => enLinea(id, { precio }))));

// ==============================
// Faltantes y envío (requieren conexión: tocan más de un documento)
// ==============================

async function leerOrden(transaccion, id, estado) {
    const snap = await transaccion.get(ordenRef(id));
    if (snap.data()?.estado !== estado) throw new ErrorDePedido("El pedido cambió en otra pantalla. Revisalo");
    return snap.data();
}

/** Pasa un faltante al pedido. Si el producto ya estaba con la misma unidad, suma la cantidad. */
export const incorporarFaltante = (orden, faltante, producto, { cantidad, unidad, observaciones, precio }) =>
    runTransaction(db, async (transaccion) => {
        const { lineas } = await leerOrden(transaccion, orden.id, ESTADO_ORDEN.EN_PREPARACION);
        const actual = (await transaccion.get(faltanteRef(faltante.id))).data();
        if (actual?.estado !== ESTADO_FALTANTE.PENDIENTE || actual.pedidoId) {
            throw new ErrorDePedido("Ese faltante ya fue incorporado o descartado");
        }

        const base = producto.codigo ? idDeProducto(producto) : `faltante_${faltante.id}`;
        const existente = lineas[base];
        const suma = existente?.descripcion && existente.unidad === unidad;
        const cambios = suma
            ? enLinea(base, {
                  cantidad: redondearCantidad(existente.cantidad + cantidad),
                  observaciones: [existente.observaciones, observaciones].filter(Boolean).join(" · "),
                  faltantes: arrayUnion(faltante.id),
              })
            : enLinea(existente ? `${base}_${faltante.id}` : base, {
                  ...datosDeProducto({ ...producto, precio }),
                  cantidad,
                  unidad,
                  observaciones,
                  precioManual: precio !== null && precio !== producto.precio,
                  faltantes: [faltante.id],
                  orden: Date.now(),
              });

        transaccion.update(ordenRef(orden.id), { ...cambios, ...quienYCuando() });
        transaccion.update(faltanteRef(faltante.id), { pedidoId: orden.id, pedidoFecha: fechaDeOrden(orden) });
    });

/** Lee los faltantes de este pedido; los que ya no le pertenecen se ignoran. */
async function leerFaltantes(transaccion, ordenId, ids) {
    const leidos = await Promise.all(ids.map((id) => transaccion.get(faltanteRef(id))));
    return leidos.filter((snap) => snap.data()?.pedidoId === ordenId).map(({ ref }) => ref);
}

const faltantesDe = (mapa) => Object.values(mapa).flatMap(({ faltantes }) => faltantes ?? []);

const liberar = (transaccion, faltantes) =>
    faltantes.forEach((ref) => transaccion.update(ref, { pedidoId: null, pedidoFecha: null }));

/** Quita una línea. Sus faltantes vuelven a estar disponibles. */
export function quitarLinea(orden, linea) {
    if (!linea.faltantes.length) return actualizar(orden.id, { [`lineas.${linea.id}`]: deleteField() });
    return runTransaction(db, async (transaccion) => {
        const { lineas } = await leerOrden(transaccion, orden.id, ESTADO_ORDEN.EN_PREPARACION);
        const faltantes = await leerFaltantes(transaccion, orden.id, lineas[linea.id]?.faltantes ?? []);
        transaccion.update(ordenRef(orden.id), { [`lineas.${linea.id}`]: deleteField(), ...quienYCuando() });
        liberar(transaccion, faltantes);
    });
}

/** Completa el despacho de un pedido enviado que quedó sin ese dato. Si ya lo tiene, no se cambia. */
export const completarDespacho = (orden, despacho) =>
    runTransaction(db, async (transaccion) => {
        const { envio } = await leerOrden(transaccion, orden.id, ESTADO_ORDEN.ENVIADO);
        if (envio.despacho) throw new ErrorDePedido("El pedido ya tiene un medio de despacho");
        transaccion.update(ordenRef(orden.id), { "envio.despacho": despacho, ...quienYCuando() });
    });

/** Cambia la fecha del pedido (aaaa-mm-dd), también en sus faltantes, que la muestran. */
export const cambiarFecha = (orden, fecha) =>
    runTransaction(db, async (transaccion) => {
        const { lineas } = await leerOrden(transaccion, orden.id, ESTADO_ORDEN.EN_PREPARACION);
        const faltantes = await leerFaltantes(transaccion, orden.id, faltantesDe(lineas));
        transaccion.update(ordenRef(orden.id), { fecha, ...quienYCuando() });
        faltantes.forEach((ref) => transaccion.update(ref, { pedidoFecha: formatearFechaIso(fecha) }));
    });

const movimiento = (estado, extra) => ({
    estado,
    usuario: auth.currentUser.email,
    fecha: Timestamp.now(),
    ...extra,
});

/** Vuelve a dejar pendientes los faltantes que se habían dado por atendidos. */
const reactivar = (transaccion, faltantes, motivo, extra) =>
    faltantes.forEach((ref) =>
        transaccion.update(ref, {
            estado: ESTADO_FALTANTE.PENDIENTE,
            movimientos: arrayUnion(movimiento(ESTADO_FALTANTE.PENDIENTE, { motivo })),
            ...extra,
        })
    );

/**
 * Elimina un pedido, enviado o en preparación. Sus faltantes vuelven a pendientes.
 * Su registro en Trazabilidad no se borra: se administra desde ese módulo.
 */
export const eliminarOrden = (orden) =>
    runTransaction(db, async (transaccion) => {
        // Si cambió de estado, lo que se confirmó ya no es lo que se eliminaría
        const datos = await leerOrden(transaccion, orden.id, orden.estado);
        const enviado = orden.estado === ESTADO_ORDEN.ENVIADO;
        const faltantes = await leerFaltantes(
            transaccion,
            orden.id,
            faltantesDe(enviado ? datos.envio.lineas : datos.lineas)
        );
        transaccion.delete(ordenRef(orden.id));
        if (!esNumerada(datos)) contarOrden(transaccion, datos.proveedorId, -1);
        if (enviado) {
            reactivar(transaccion, faltantes, `Se eliminó el pedido enviado del ${fechaDeOrden(orden)}`, {
                pedidoId: null,
                pedidoFecha: null,
            });
        } else {
            liberar(transaccion, faltantes);
        }
    });

/**
 * Deja el pedido enviado hoy en Trazabilidad, con los mismos datos que una carga a mano desde ese módulo.
 * El registro lleva el ID del pedido: si se vuelve a enviar se actualiza su salida, nunca se duplica.
 * Con la llegada ya cargada no se toca. Devuelve la escritura pendiente: Firestore exige leer antes de escribir.
 */
async function prepararTrazabilidad(transaccion, ordenId, { proveedorId, proveedorNombre }) {
    const ref = doc(db, COLECCION_PEDIDOS, ordenId);
    const registro = (await transaccion.get(ref)).data();
    const fechaSalida = hoyArgentina();
    return () => {
        if (!registro) {
            transaccion.set(ref, {
                proveedorId,
                proveedorNombre,
                fechaSalida,
                fechaLlegada: null,
                fechaCreacion: serverTimestamp(),
            });
        } else if (!registro.fechaLlegada) {
            transaccion.update(ref, { fechaSalida });
        }
    };
}

/** Confirma el envío: congela precios y condiciones, atiende los faltantes y lo registra en Trazabilidad. */
export const enviarOrden = (orden) =>
    runTransaction(db, async (transaccion) => {
        const datos = await leerOrden(transaccion, orden.id, ESTADO_ORDEN.EN_PREPARACION);
        const { lineas, condiciones, despacho = "" } = datos;
        const validas = Object.fromEntries(aLineas(lineas).map(({ id, ...linea }) => [id, linea]));
        if (!Object.keys(validas).length) throw new ErrorDePedido("El pedido no tiene productos");

        const faltantes = await leerFaltantes(transaccion, orden.id, faltantesDe(validas));
        const registrarEnTrazabilidad = await prepararTrazabilidad(transaccion, orden.id, datos);
        transaccion.update(ordenRef(orden.id), {
            estado: ESTADO_ORDEN.ENVIADO,
            envio: { lineas: validas, condiciones, despacho, fecha: Timestamp.now(), usuario: auth.currentUser.email },
            movimientos: arrayUnion(movimiento(ESTADO_ORDEN.ENVIADO)),
            ...quienYCuando(),
        });
        faltantes.forEach((ref) =>
            transaccion.update(ref, {
                estado: ESTADO_FALTANTE.ATENDIDO,
                movimientos: arrayUnion(movimiento(ESTADO_FALTANTE.ATENDIDO, { motivo: `Pedido del ${fechaDeOrden(orden)}` })),
            })
        );
        registrarEnTrazabilidad();
    });

/**
 * Deshace un envío marcado por error: vuelve a preparación con los mismos precios y condiciones.
 * Su registro en Trazabilidad se conserva y se actualiza al enviarlo otra vez.
 */
export const reabrirOrden = (orden) =>
    runTransaction(db, async (transaccion) => {
        const { envio } = await leerOrden(transaccion, orden.id, ESTADO_ORDEN.ENVIADO);
        const faltantes = await leerFaltantes(transaccion, orden.id, faltantesDe(envio.lineas));
        transaccion.update(ordenRef(orden.id), {
            estado: ESTADO_ORDEN.EN_PREPARACION,
            lineas: envio.lineas,
            condiciones: envio.condiciones,
            despacho: envio.despacho ?? "",
            envio: null,
            movimientos: arrayUnion(movimiento(ESTADO_ORDEN.EN_PREPARACION)),
            ...quienYCuando(),
        });
        reactivar(transaccion, faltantes, `Se reabrió el pedido del ${fechaDeOrden(orden)}`);
    });
