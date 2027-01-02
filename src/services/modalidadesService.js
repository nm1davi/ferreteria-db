import { deleteField, doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { COLECCION_MODALIDADES } from "../constants/ordenes";
import { idDeProducto } from "../utils/ordenes";

/** Modalidades de compra recordadas de un proveedor. Solo se usan al agregar el producto a un pedido. */
const modalidadesRef = (proveedorId) => doc(db, COLECCION_MODALIDADES, proveedorId);

/** Escucha las recordadas: { ID del producto: modalidad }. */
export const suscribirModalidades = (proveedorId, alCambiar, alFallar) =>
    onSnapshot(modalidadesRef(proveedorId), (d) => alCambiar(d.data()?.productos ?? {}), alFallar);

/** Recuerda la modalidad de un producto; con `null` la olvida. */
export const recordarModalidad = (proveedorId, producto, compra) =>
    setDoc(modalidadesRef(proveedorId), { productos: { [idDeProducto(producto)]: compra ?? deleteField() } }, { merge: true });
