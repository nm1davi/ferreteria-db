import { collection, doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import { COLECCION_CONDICIONES } from "../constants/ordenes";

/** Escucha las condiciones comerciales: { proveedorId: condiciones }. */
export const suscribirCondiciones = (alCambiar, alFallar) =>
    onSnapshot(
        collection(db, COLECCION_CONDICIONES),
        (snap) => alCambiar(Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]))),
        alFallar
    );

export const guardarCondiciones = (
    proveedorId,
    { descuento, ivaIncluido, alicuotaIva, presupuestoMinimo, presupuestoMaximo }
) =>
    setDoc(doc(db, COLECCION_CONDICIONES, proveedorId), {
        descuento,
        ivaIncluido,
        alicuotaIva,
        presupuestoMinimo,
        presupuestoMaximo,
        actualizadoPor: auth.currentUser.email,
        fechaActualizacion: serverTimestamp(),
    });
