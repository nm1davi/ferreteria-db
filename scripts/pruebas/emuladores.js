/** Conexión de los scripts de prueba. Solo funciona contra emuladores en esta computadora. */
const PROYECTO = "demo-ferreteria-db";
process.env.METADATA_SERVER_DETECTION = "none"; // no buscar credenciales de Google

for (const variable of ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"]) {
    if (!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env[variable] || "")) {
        console.error(`Detenido: ${variable} no apunta a un emulador local. Usá "npm run pruebas".`);
        process.exit(1);
    }
}

const admin = require("firebase-admin");
admin.initializeApp({ projectId: PROYECTO });

// Cuenta inventada: existe solo dentro del emulador
const USUARIO = { email: "prueba@ferreteria.test", password: "solo-emulador" };

module.exports = { admin, PROYECTO, USUARIO };
