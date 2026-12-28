import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    onSnapshot,
    query,
    runTransaction,
    serverTimestamp,
    updateDoc,
    where,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { COLECCION_PEDIDOS, COLECCION_PROVEEDORES } from "../constants/pedidos";

const pedidosRef = () => collection(db, COLECCION_PEDIDOS);
const pedidoRef = (id) => doc(db, COLECCION_PEDIDOS, id);
const proveedoresRef = () => collection(db, COLECCION_PROVEEDORES);

const aObjeto = (d) => ({ id: d.id, ...d.data() });

// ==============================
// Proveedores
// ==============================

/** "  Casa   Neri " → "CASA NERI" */
export const normalizarNombreProveedor = (nombre) => nombre.trim().replace(/\s+/g, " ").toUpperCase();

/**
 * El ID es el propio nombre, así Firestore impide los duplicados exactos.
 * La barra no está permitida en un ID. (Misma regla que scripts/seedProveedores.js)
 */
const idProveedor = (nombre) => nombre.replace(/%/g, "%25").replace(/\//g, "%2F");

/** Escucha los proveedores ordenados A → Z. Devuelve la función para desuscribirse. */
export const suscribirProveedores = (alCambiar, alFallar) =>
    onSnapshot(
        proveedoresRef(),
        (snap) => alCambiar(snap.docs.map(aObjeto).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))),
        alFallar
    );

/** Agrega un proveedor. Si el nombre ya existe no lo modifica y devuelve `creado: false`. */
export async function crearProveedor(nombreIngresado) {
    const nombre = normalizarNombreProveedor(nombreIngresado);
    const id = idProveedor(nombre);
    const ref = doc(db, COLECCION_PROVEEDORES, id);

    const creado = await runTransaction(db, async (transaccion) => {
        const snap = await transaccion.get(ref);
        if (snap.exists()) return false;
        transaccion.set(ref, { nombre, fechaCreacion: serverTimestamp() });
        return true;
    });

    return { id, nombre, creado };
}

// ==============================
// Pedidos
// ==============================

// Recién creado, el timestamp del servidor todavía es null: va primero
const momentoDeCarga = ({ fechaCreacion }) => fechaCreacion?.toMillis?.() ?? Infinity;

/** Más recientes primero; a igual fecha de salida, el último cargado */
export const ordenarPorSalida = (pedidos) =>
    [...pedidos].sort((a, b) => {
        if (a.fechaSalida !== b.fechaSalida) return a.fechaSalida < b.fechaSalida ? 1 : -1;
        const [cargaA, cargaB] = [momentoDeCarga(a), momentoDeCarga(b)];
        return cargaA === cargaB ? 0 : cargaB > cargaA ? 1 : -1;
    });

/** Escucha todos los pedidos (historial completo). Devuelve la función para desuscribirse. */
export const suscribirPedidos = (alCambiar, alFallar) =>
    onSnapshot(pedidosRef(), (snap) => alCambiar(ordenarPorSalida(snap.docs.map(aObjeto))), alFallar);

/** Escucha solo los pedidos sin llegada (para el indicador del menú). */
export const suscribirPedidosSinLlegada = (alCambiar, alFallar) =>
    onSnapshot(
        query(pedidosRef(), where("fechaLlegada", "==", null)),
        (snap) => alCambiar(snap.docs.map(aObjeto)),
        alFallar
    );

export const crearPedido = ({ proveedorId, proveedorNombre, fechaSalida }) =>
    addDoc(pedidosRef(), {
        proveedorId,
        proveedorNombre,
        fechaSalida,
        fechaLlegada: null,
        fechaCreacion: serverTimestamp(),
    });

export const actualizarPedido = (id, cambios) => updateDoc(pedidoRef(id), cambios);

export const eliminarPedido = (id) => deleteDoc(pedidoRef(id));
