import {
    collection,
    deleteDoc,
    doc,
    getCountFromServer,
    getDoc,
    getDocs,
    query,
    setDoc,
    updateDoc,
    where,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { CAMPO_CLIENTE, COLECCION_CLIENTES, PREFIJO_ID_CLIENTE } from "../constants";

const clientesRef = () => collection(db, COLECCION_CLIENTES);
const clienteRef = (id) => doc(db, COLECCION_CLIENTES, id);

/** Datos del formulario → documento de Firestore */
export const aDocumentoCliente = ({ razonSocial, cuit, telefono, mail }) => ({
    [CAMPO_CLIENTE.RAZON_SOCIAL]: razonSocial,
    [CAMPO_CLIENTE.CUIT]: Number(cuit),
    [CAMPO_CLIENTE.TELEFONO]: Number(telefono),
    [CAMPO_CLIENTE.MAIL]: mail,
});

/** Documento de Firestore → datos del formulario */
export const aFormularioCliente = (documento) => ({
    razonSocial: documento[CAMPO_CLIENTE.RAZON_SOCIAL] ?? "",
    cuit: documento[CAMPO_CLIENTE.CUIT] ?? "",
    telefono: documento[CAMPO_CLIENTE.TELEFONO] ?? "",
    mail: documento[CAMPO_CLIENTE.MAIL] ?? "",
});

/** Lista de clientes ordenada A → Z por razón social */
export async function obtenerClientes() {
    const snap = await getDocs(clientesRef());
    const clientes = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

    const razonSocial = (cliente) => cliente[CAMPO_CLIENTE.RAZON_SOCIAL]?.toLowerCase() || "";
    return clientes.sort((a, b) => razonSocial(a).localeCompare(razonSocial(b)));
}

/** Cantidad de clientes registrados (consulta de conteo, no descarga los documentos) */
export async function contarClientes() {
    const snap = await getCountFromServer(clientesRef());
    return snap.data().count;
}

/** Devuelve los datos del cliente o null si no existe */
export async function obtenerCliente(id) {
    const snap = await getDoc(clienteRef(id));
    return snap.exists() ? snap.data() : null;
}

/** Busca el mayor N entre los IDs "ClienteN" */
export async function obtenerUltimoNumeroCliente() {
    const snap = await getDocs(clientesRef());
    const numeros = snap.docs
        .map((d) => parseInt(d.id.replace(PREFIJO_ID_CLIENTE, "")))
        .filter((n) => !isNaN(n));

    return numeros.length > 0 ? Math.max(...numeros) : 0;
}

export async function existeCuit(cuit) {
    const snap = await getDocs(query(clientesRef(), where(CAMPO_CLIENTE.CUIT, "==", Number(cuit))));
    return !snap.empty;
}

export const generarIdCliente = (numero) => `${PREFIJO_ID_CLIENTE}${numero}`;

export const crearCliente = (id, datosFormulario) =>
    setDoc(clienteRef(id), aDocumentoCliente(datosFormulario));

export const actualizarCliente = (id, datosFormulario) =>
    updateDoc(clienteRef(id), aDocumentoCliente(datosFormulario));

export const eliminarCliente = (id) => deleteDoc(clienteRef(id));
