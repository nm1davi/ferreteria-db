import {
    addDoc,
    arrayUnion,
    collection,
    doc,
    onSnapshot,
    query,
    serverTimestamp,
    Timestamp,
    updateDoc,
    where,
} from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import { COLECCION_FALTANTES, ESTADO_FALTANTE } from "../constants/faltantes";

const faltantesRef = () => collection(db, COLECCION_FALTANTES);
const faltanteRef = (id) => doc(db, COLECCION_FALTANTES, id);

// Recién anotado, el timestamp del servidor todavía es null: va primero
const momento = ({ fechaCreacion }) => fechaCreacion?.toMillis() ?? Number.MAX_SAFE_INTEGER;

const suscribir = (consulta, alCambiar, alFallar) =>
    onSnapshot(
        consulta,
        { includeMetadataChanges: true }, // para saber cuándo quedó guardado en el servidor
        (snap) =>
            alCambiar(
                snap.docs
                    .map((d) => ({ id: d.id, ...d.data(), sinGuardar: d.metadata.hasPendingWrites }))
                    .sort((a, b) => momento(b) - momento(a))
            ),
        alFallar
    );

/** Escucha los faltantes pendientes de todos los proveedores. Devuelve la función para desuscribirse. */
export const suscribirPendientes = (alCambiar, alFallar) =>
    suscribir(query(faltantesRef(), where("estado", "==", ESTADO_FALTANTE.PENDIENTE)), alCambiar, alFallar);

/** Escucha los faltantes ya atendidos o descartados de un proveedor. */
export const suscribirHistorial = (proveedorId, alCambiar, alFallar) =>
    suscribir(
        query(
            faltantesRef(),
            where("proveedorId", "==", proveedorId),
            where("estado", "in", [ESTADO_FALTANTE.ATENDIDO, ESTADO_FALTANTE.DESCARTADO])
        ),
        alCambiar,
        alFallar
    );

/**
 * @param producto del catálogo { catalogoId, marca, codigo, familia, descripcion }
 *                 o anotado a mano, solo { descripcion }
 */
export const crearFaltante = (proveedor, producto, { cantidad, observaciones }) =>
    addDoc(faltantesRef(), {
        proveedorId: proveedor.id,
        proveedorNombre: proveedor.nombre,
        catalogoId: producto.catalogoId ?? null,
        marca: producto.marca ?? null,
        codigo: producto.codigo ?? null,
        familia: producto.familia ?? null,
        descripcion: producto.descripcion,
        cantidad,
        observaciones,
        estado: ESTADO_FALTANTE.PENDIENTE,
        creadoPor: auth.currentUser.email,
        fechaCreacion: serverTimestamp(),
        movimientos: [],
    });

export const actualizarFaltante = (id, cambios) => updateDoc(faltanteRef(id), cambios);

/** Cambia el estado y deja registrado quién, cuándo y por qué. */
const cambiarEstado = (id, estado, motivo = "") =>
    updateDoc(faltanteRef(id), {
        estado,
        movimientos: arrayUnion({ estado, motivo, usuario: auth.currentUser.email, fecha: Timestamp.now() }),
    });

export const descartarFaltante = (id, motivo) => cambiarEstado(id, ESTADO_FALTANTE.DESCARTADO, motivo);
export const recuperarFaltante = (id) => cambiarEstado(id, ESTADO_FALTANTE.PENDIENTE);
