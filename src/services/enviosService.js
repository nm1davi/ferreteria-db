import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import { COLECCION_CONFIGURACION, ENVIOS_INICIALES } from "../constants/ordenes";

const enviosRef = () => doc(db, COLECCION_CONFIGURACION, "envios");

/** Escucha los medios de despacho y los datos de contacto que salen en el PDF. */
export const suscribirEnvios = (alCambiar, alFallar) =>
    onSnapshot(enviosRef(), (d) => alCambiar({ ...ENVIOS_INICIALES, ...d.data() }), alFallar);

export const guardarEnvios = ({ medios, direccion, telefono, correo }) =>
    setDoc(enviosRef(), {
        medios,
        direccion,
        telefono,
        correo,
        actualizadoPor: auth.currentUser.email,
        fechaActualizacion: serverTimestamp(),
    });
