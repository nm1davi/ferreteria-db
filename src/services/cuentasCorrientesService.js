import {
    collection,
    doc,
    getDoc,
    getDocs,
    increment,
    onSnapshot,
    runTransaction,
    serverTimestamp,
    updateDoc,
    writeBatch,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import {
    COLECCION_CUENTAS_CORRIENTES,
    ESTADO_RETIRO,
    PREFIJO_ID_RETIRO,
    SUBCOLECCION_RETIROS,
} from "../constants";

// ==============================
// Referencias
// ==============================
const empresasRef = () => collection(db, COLECCION_CUENTAS_CORRIENTES);
const empresaRef = (empresaId) => doc(db, COLECCION_CUENTAS_CORRIENTES, empresaId);
const retirosRef = (empresaId) =>
    collection(db, COLECCION_CUENTAS_CORRIENTES, empresaId, SUBCOLECCION_RETIROS);
const retiroRef = (empresaId, retiroId) =>
    doc(db, COLECCION_CUENTAS_CORRIENTES, empresaId, SUBCOLECCION_RETIROS, retiroId);

const formatearIdRetiro = (numero) => `${PREFIJO_ID_RETIRO}${String(numero).padStart(4, "0")}`;

// ==============================
// Empresas
// ==============================

const aEmpresa = (d) => {
    const data = d.data();
    return {
        id: d.id, // ALTOS_DEL_PLATA
        nombre: data.nombre, // "ALTOS DEL PLATA"
        retirosAFacturar: data.retirosAFacturar || 0,
    };
};

const ordenarPorNombre = (empresas) => empresas.sort((a, b) => a.nombre.localeCompare(b.nombre));

/**
 * Escucha en tiempo real la lista de empresas (para los contadores del menú y el inicio).
 * Devuelve la función para desuscribirse.
 */
export const suscribirEmpresas = (alCambiar, alFallar) =>
    onSnapshot(
        empresasRef(),
        (snap) => alCambiar(ordenarPorNombre(snap.docs.map(aEmpresa))),
        alFallar
    );

/** Suma los contadores de retiros a facturar */
export const totalRetirosAFacturar = (empresas) =>
    empresas.reduce((total, empresa) => total + empresa.retirosAFacturar, 0);

// ==============================
// Retiros
// ==============================

export async function obtenerRetiros(empresaId) {
    const snap = await getDocs(retirosRef(empresaId));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function obtenerRetiro(empresaId, retiroId) {
    const snap = await getDoc(retiroRef(empresaId, retiroId));
    return snap.exists() ? snap.data() : null;
}

/** Escucha los cambios de un retiro en tiempo real. Devuelve la función para desuscribirse. */
export const suscribirRetiro = (empresaId, retiroId, alCambiar) =>
    onSnapshot(retiroRef(empresaId, retiroId), (snap) => {
        if (snap.exists()) alCambiar(snap.data());
    });

export const actualizarRetiro = (empresaId, retiroId, datos) =>
    updateDoc(retiroRef(empresaId, retiroId), datos);

/**
 * Crea un retiro nuevo con ID correlativo (RETIRO-0001, RETIRO-0002...).
 * Usa una transacción para que dos usuarios a la vez nunca generen el mismo número.
 */
export async function crearRetiro(empresaId) {
    return runTransaction(db, async (transaccion) => {
        const refEmpresa = empresaRef(empresaId);
        const empresaSnap = await transaccion.get(refEmpresa);

        const contador = (empresaSnap.data().contadorRetiros || 0) + 1;
        const idRetiro = formatearIdRetiro(contador);

        transaccion.update(refEmpresa, { contadorRetiros: contador });
        transaccion.set(retiroRef(empresaId, idRetiro), {
            estado: ESTADO_RETIRO.ABIERTO,
            fechaCreacion: serverTimestamp(),
            fechaCierre: null,
            totalParcial: 0,
        });

        return idRetiro;
    });
}

/**
 * Cambia el estado de un retiro (A FACTURAR ↔ FACTURADO) y ajusta el contador de la empresa:
 *  - pasa a "a-facturar"               → suma 1
 *  - pasa de "a-facturar" a "facturado" → resta 1
 */
export async function cambiarEstadoRetiro(empresaId, retiro, nuevoEstado) {
    const estadoActual = retiro.estado || ESTADO_RETIRO.ABIERTO;
    if (estadoActual === nuevoEstado) return false;

    const batch = writeBatch(db);
    const refEmpresa = empresaRef(empresaId);

    if (nuevoEstado === ESTADO_RETIRO.A_FACTURAR) {
        batch.update(refEmpresa, { retirosAFacturar: increment(1) });
    }

    if (estadoActual === ESTADO_RETIRO.A_FACTURAR && nuevoEstado === ESTADO_RETIRO.FACTURADO) {
        batch.update(refEmpresa, { retirosAFacturar: increment(-1) });
    }

    batch.update(retiroRef(empresaId, retiro.id), { estado: nuevoEstado });
    await batch.commit();

    return true;
}

/**
 * Guarda la firma, cierra el retiro (estado "a-facturar") y
 * suma 1 al contador de la empresa solo si antes no estaba "a-facturar".
 */
export async function firmarRetiro(empresaId, retiroId, firmaPng) {
    const refRetiro = retiroRef(empresaId, retiroId);

    const snap = await getDoc(refRetiro);
    const estadoAnterior = snap.data().estado || ESTADO_RETIRO.ABIERTO;

    const batch = writeBatch(db);

    batch.update(refRetiro, {
        firma: firmaPng,
        estado: ESTADO_RETIRO.A_FACTURAR,
        fechaCierre: serverTimestamp(),
    });

    if (estadoAnterior !== ESTADO_RETIRO.A_FACTURAR) {
        batch.update(empresaRef(empresaId), { retirosAFacturar: increment(1) });
    }

    await batch.commit();
}
