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
import { COLECCION_FALTANTES, ESTADO_FALTANTE } from "../constants/faltantes";
import { COLECCION_CONDICIONES, COLECCION_MODALIDADES, COLECCION_ORDENES, ESTADO_ORDEN } from "../constants/ordenes";
import { COLECCION_PEDIDOS, COLECCION_PROVEEDORES } from "../constants/pedidos";
import { normalizarNombreProveedor } from "./pedidosService";

/**
 * Administración de la lista de proveedores, compartida con Trazabilidad. Todo lo de un proveedor se guarda
 * con su ID, que nunca cambia: al editar el nombre no se mueve ni se pierde nada.
 */
const proveedorRef = (id) => doc(db, COLECCION_PROVEEDORES, id);

const consultar = async (coleccion, proveedorId) =>
    (await getDocsFromServer(query(collection(db, coleccion), where("proveedorId", "==", proveedorId)))).docs;

/**
 * Qué tiene cargado un proveedor, consultado al servidor. Falla sin conexión.
 * @returns {{ impiden: string[], descartados: Array, vacios: Array }} `impiden`: registros por los que no se puede
 * eliminar. Los faltantes descartados y los catálogos sin listas no lo impiden: se eliminan con el proveedor.
 */
export async function registrosDe(proveedorId) {
    const [pedidos, faltantes, catalogos, trazabilidad] = await Promise.all(
        [COLECCION_ORDENES, COLECCION_FALTANTES, COLECCION_CATALOGOS, COLECCION_PEDIDOS].map((coleccion) =>
            consultar(coleccion, proveedorId)
        )
    );
    const listas = await Promise.all(
        catalogos.map(({ ref }) => getDocsFromServer(query(collection(ref, "listas"), limit(1))))
    );
    const descartados = faltantes.filter((faltante) => faltante.data().estado === ESTADO_FALTANTE.DESCARTADO);
    return {
        impiden: [
            pedidos.length > 0 && "pedidos",
            faltantes.length > descartados.length && "faltantes",
            listas.some(({ empty }) => !empty) && "listas de precios",
            trazabilidad.length > 0 && "registros en Trazabilidad",
        ].filter(Boolean),
        descartados: descartados.map(({ ref }) => ref),
        vacios: catalogos.map(({ ref }) => ref),
    };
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

/** Elimina un proveedor sin registros, con lo que no lo impide. Si tiene registros no lo toca y devuelve `false`. */
export async function eliminarProveedor(proveedorId) {
    const { impiden, descartados, vacios } = await registrosDe(proveedorId);
    if (impiden.length) return false;
    return runTransaction(db, async (transaccion) => {
        // Se vuelve a leer: alguien pudo recuperar un faltante o cargar una lista mientras tanto
        const [faltantes, catalogos] = await Promise.all(
            [descartados, vacios].map((refs) => Promise.all(refs.map((ref) => transaccion.get(ref))))
        );
        if (faltantes.some((faltante) => faltante.exists() && faltante.data().estado !== ESTADO_FALTANTE.DESCARTADO)) {
            return false;
        }
        if (catalogos.some((catalogo) => catalogo.data()?.listaActiva)) return false;

        await transaccion.get(proveedorRef(proveedorId)); // sin conexión falla acá, en lugar de quedar pendiente
        [...descartados, ...vacios].forEach((ref) => transaccion.delete(ref));
        transaccion.delete(proveedorRef(proveedorId));
        transaccion.delete(doc(db, COLECCION_CONDICIONES, proveedorId));
        transaccion.delete(doc(db, COLECCION_MODALIDADES, proveedorId));
        return true;
    });
}
