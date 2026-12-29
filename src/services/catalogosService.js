import {
    collection,
    deleteDoc,
    doc,
    getDocFromServer,
    getDocs,
    onSnapshot,
    query,
    runTransaction,
    serverTimestamp,
    setDoc,
    where,
    writeBatch,
} from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import { COLECCION_CATALOGOS, PRODUCTOS_POR_PARTE } from "../constants/catalogos";

const catalogoRef = (catalogoId) => doc(db, COLECCION_CATALOGOS, catalogoId);
const listasRef = (catalogoId) => collection(catalogoRef(catalogoId), "listas");
const listaRef = (catalogoId, listaId) => doc(listasRef(catalogoId), listaId);
const partesRef = (catalogoId, listaId) => collection(listaRef(catalogoId, listaId), "partes");
const parteRef = (catalogoId, listaId, n) => doc(partesRef(catalogoId, listaId), String(n).padStart(3, "0"));

const aObjeto = (d) => ({ id: d.id, ...d.data() });

/** La misma lista cargada dos veces tiene el mismo ID: se reemplaza en vez de duplicarse */
export const idLista = ({ vigencia, numero }) => `${vigencia}_${numero}`;

/** Escucha los catálogos del proveedor, cada uno con el resumen de su lista en uso. */
export const suscribirCatalogos = (proveedorId, alCambiar, alFallar) =>
    onSnapshot(
        query(collection(db, COLECCION_CATALOGOS), where("proveedorId", "==", proveedorId)),
        (snap) => alCambiar(snap.docs.map(aObjeto)),
        alFallar
    );

/** Escucha las listas cargadas de un catálogo, de la más nueva a la más vieja. */
export const suscribirListas = (catalogoId, alCambiar, alFallar) =>
    onSnapshot(
        listasRef(catalogoId),
        (snap) => alCambiar(snap.docs.map(aObjeto).sort((a, b) => b.id.localeCompare(a.id))),
        alFallar
    );

const productosLeidos = new Map(); // evita releer una lista que no cambió

/** Productos de una lista. `version` cambia cada vez que la lista se vuelve a cargar. */
export function obtenerProductos(catalogoId, { id, version, cantidad }) {
    const clave = `${catalogoId}/${id}/${version}`;
    if (!productosLeidos.has(clave)) {
        const lectura = getDocs(partesRef(catalogoId, id)).then((snap) => {
            const productos = snap.docs.flatMap((parte) => parte.data().productos);
            if (productos.length !== cantidad) throw new Error("La lista se leyó incompleta");
            return productos;
        });
        lectura.catch(() => productosLeidos.delete(clave));
        productosLeidos.set(clave, lectura);
    }
    return productosLeidos.get(clave);
}

const conLimite = (promesa, segundos) => {
    let reloj;
    const limite = new Promise((_, rechazar) => {
        reloj = setTimeout(() => rechazar(new Error("La base no respondió")), segundos * 1000);
    });
    return Promise.race([promesa, limite]).finally(() => clearTimeout(reloj));
};

/** Escribe, lee del servidor y borra un dato de control. Falla si la base no guarda de verdad. */
async function comprobarConexion() {
    const ref = catalogoRef(`_comprobacion-${auth.currentUser.uid}`);
    const marca = String(Date.now());
    const prueba = async () => {
        await setDoc(ref, { marca });
        const leido = await getDocFromServer(ref);
        await deleteDoc(ref);
        if (leido.data()?.marca !== marca) throw new Error("La base no devolvió lo guardado");
    };
    await conLimite(prueba(), 15);
}

const resumenDe = ({ id, numero, vigencia, cantidad, sinPrecio, version }) => ({
    id,
    numero,
    vigencia,
    cantidad,
    sinPrecio,
    version,
});

/** Guarda la lista completa y la pone en uso, todo junto: o queda entera o no queda nada. */
export async function guardarLista({ proveedorId, catalogoId, marca, formato, numero, vigencia, archivo, productos }) {
    await comprobarConexion();

    const id = idLista({ vigencia, numero });
    const partes = Math.ceil(productos.length / PRODUCTOS_POR_PARTE);
    const lista = {
        numero,
        vigencia,
        cantidad: productos.length,
        sinPrecio: productos.filter(({ precio }) => precio === null).length,
        version: String(Date.now()),
    };

    const anteriores = await getDocs(partesRef(catalogoId, id));
    const lote = writeBatch(db);
    anteriores.docs.slice(partes).forEach((parte) => lote.delete(parte.ref));
    for (let n = 0; n < partes; n++) {
        lote.set(parteRef(catalogoId, id, n), {
            productos: productos.slice(n * PRODUCTOS_POR_PARTE, (n + 1) * PRODUCTOS_POR_PARTE),
        });
    }
    lote.set(listaRef(catalogoId, id), {
        ...lista,
        partes,
        archivo,
        cargadaPor: auth.currentUser.email,
        fechaCarga: serverTimestamp(),
    });
    lote.set(catalogoRef(catalogoId), {
        proveedorId,
        marca,
        ...(formato && { formato }), // qué es cada columna, para la próxima lista
        listaActiva: resumenDe({ id, ...lista }),
    });
    await lote.commit();
}

/** Vuelve a usar una lista cargada antes. */
export const activarLista = (catalogoId, listaId) =>
    runTransaction(db, async (transaccion) => {
        const snap = await transaccion.get(listaRef(catalogoId, listaId));
        if (!snap.exists()) throw new Error("La lista ya no existe");
        transaccion.update(catalogoRef(catalogoId), { listaActiva: resumenDe(aObjeto(snap)) });
    });

/**
 * Elimina una lista. Los pedidos y faltantes guardan sus propios datos: no cambian.
 * @param enUso lo que se confirmó. Si es la lista en uso, el catálogo queda sin productos hasta activar otra.
 */
export const eliminarLista = (catalogoId, listaId, enUso) =>
    runTransaction(db, async (transaccion) => {
        const [catalogo, lista] = await Promise.all([
            transaccion.get(catalogoRef(catalogoId)),
            transaccion.get(listaRef(catalogoId, listaId)),
        ]);
        if ((catalogo.data()?.listaActiva?.id === listaId) !== enUso) throw new Error("La lista en uso cambió");
        if (!lista.exists()) return;
        if (enUso) transaccion.update(catalogo.ref, { listaActiva: null });
        for (let n = 0; n < lista.data().partes; n++) transaccion.delete(parteRef(catalogoId, listaId, n));
        transaccion.delete(lista.ref);
    });

/** "Tornillos & Cía" → "PROVEEDOR__TORNILLOS-CIA" */
export const idCatalogo = (proveedorId, marca) =>
    `${proveedorId}__${marca
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "-")
        .replace(/^-|-$/g, "")}`;

/** Quita un catálogo agregado desde la aplicación, cuando ya no tiene listas. */
export const eliminarCatalogo = (catalogoId) => deleteDoc(catalogoRef(catalogoId));
