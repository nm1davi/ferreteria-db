import {
    collection,
    deleteField,
    doc,
    getDocs,
    getDocsFromServer,
    limit,
    query,
    runTransaction,
    updateDoc,
    where,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { COLECCION_CATALOGOS } from "../constants/catalogos";
import { COLECCION_FALTANTES } from "../constants/faltantes";
import { COLECCION_CONDICIONES, COLECCION_ORDENES, ESTADO_ORDEN } from "../constants/ordenes";
import { COLECCION_PEDIDOS, COLECCION_PROVEEDORES } from "../constants/pedidos";
import { normalizarNombreProveedor } from "./pedidosService";

/**
 * Administración de la lista de proveedores, compartida con Trazabilidad. Todo lo de un proveedor se guarda
 * con su ID, que nunca cambia: al editar el nombre no se mueve ni se pierde nada.
 */
const proveedorRef = (id) => doc(db, COLECCION_PROVEEDORES, id);

const REGISTROS = [
    { coleccion: COLECCION_ORDENES, texto: "pedidos" },
    { coleccion: COLECCION_FALTANTES, texto: "faltantes" },
    { coleccion: COLECCION_CATALOGOS, texto: "listas de precios" },
    { coleccion: COLECCION_PEDIDOS, texto: "registros en Trazabilidad" },
];

/** Qué tiene cargado un proveedor, consultado al servidor: ["pedidos", "faltantes"]. Falla sin conexión. */
export async function registrosDe(proveedorId) {
    const resultados = await Promise.all(
        REGISTROS.map(({ coleccion }) =>
            getDocsFromServer(query(collection(db, coleccion), where("proveedorId", "==", proveedorId), limit(1)))
        )
    );
    return REGISTROS.filter((_, i) => !resultados[i].empty).map(({ texto }) => texto);
}

/** Cambia el nombre, también en los pedidos en preparación. Los enviados conservan el que tenían. */
export async function renombrarProveedor(proveedorId, nombreIngresado) {
    const nombre = normalizarNombreProveedor(nombreIngresado);
    const pedidos = await getDocs(
        query(
            collection(db, COLECCION_ORDENES),
            where("proveedorId", "==", proveedorId),
            where("estado", "==", ESTADO_ORDEN.EN_PREPARACION)
        )
    );
    await runTransaction(db, async (transaccion) => {
        const actuales = await Promise.all(pedidos.docs.map(({ ref }) => transaccion.get(ref)));
        transaccion.update(proveedorRef(proveedorId), { nombre });
        actuales
            .filter((pedido) => pedido.data()?.estado === ESTADO_ORDEN.EN_PREPARACION)
            .forEach(({ ref }) => transaccion.update(ref, { proveedorNombre: nombre }));
    });
    return nombre;
}

/** Oculta o vuelve a mostrar un proveedor en el índice del módulo. Trazabilidad no usa este dato. */
export const ocultarProveedor = (proveedorId, oculto) =>
    updateDoc(proveedorRef(proveedorId), { oculto: oculto || deleteField() });

/** Elimina un proveedor sin registros, con sus condiciones. Si tiene registros no lo toca y devuelve `false`. */
export async function eliminarProveedor(proveedorId) {
    if ((await registrosDe(proveedorId)).length) return false;
    await runTransaction(db, async (transaccion) => {
        await transaccion.get(proveedorRef(proveedorId)); // sin conexión falla acá, en lugar de quedar pendiente
        transaccion.delete(proveedorRef(proveedorId));
        transaccion.delete(doc(db, COLECCION_CONDICIONES, proveedorId));
    });
    return true;
}
