import { initializeApp, getApps, getApp } from "firebase/app";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { entorno, exigirEntornoSeguro, PROYECTO_EMULADOR } from "../config/entorno";

// Antes que nada: una versión de prueba nunca se conecta a la base real
exigirEntornoSeguro();

// En desarrollo se ignora el .env; en el resto, las credenciales vienen de ahí o de Vercel (ver README)
const firebaseConfig = entorno.usaEmuladores
    ? { apiKey: "emulador", authDomain: "localhost", projectId: PROYECTO_EMULADOR }
    : {
          apiKey: process.env.REACT_APP_FIREBASE_API_KEY,
          authDomain: process.env.REACT_APP_FIREBASE_AUTH_DOMAIN,
          projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID,
          storageBucket: process.env.REACT_APP_FIREBASE_STORAGE_BUCKET,
          messagingSenderId: process.env.REACT_APP_FIREBASE_MESSAGING_SENDER_ID,
          appId: process.env.REACT_APP_FIREBASE_APP_ID,
          measurementId: process.env.REACT_APP_FIREBASE_MEASUREMENT_ID,
      };

const yaIniciada = getApps().length > 0;
const app = yaIniciada ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app);
export const auth = getAuth(app);

// Puertos definidos en firebase.json
if (entorno.usaEmuladores && !yaIniciada) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
}
