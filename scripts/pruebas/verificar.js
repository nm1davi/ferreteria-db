/** Comprueba login, persistencia y permisos ficticios contra los emuladores con datos ficticios. */
const { PROYECTO, USUARIO } = require("./emuladores");
const { deleteApp, initializeApp } = require("firebase/app");
const { connectAuthEmulator, getAuth, signInWithEmailAndPassword } = require("firebase/auth");
const {
    collection,
    connectFirestoreEmulator,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    getFirestore,
    increment,
    serverTimestamp,
    setDoc,
    setLogLevel,
    updateDoc,
    writeBatch,
} = require("firebase/firestore");

setLogLevel("silent"); // los rechazos esperados no son errores

function conectar(nombre) {
    const app = initializeApp({ apiKey: "emulador", projectId: PROYECTO }, nombre);
    const auth = getAuth(app);
    connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, { disableWarnings: true });
    const db = getFirestore(app);
    const [host, puerto] = process.env.FIRESTORE_EMULATOR_HOST.split(":");
    connectFirestoreEmulator(db, host, Number(puerto));
    return { app, auth, db };
}

let fallas = 0;
async function comprobar(nombre, prueba) {
    try {
        await prueba();
        console.log(`  ✓ ${nombre}`);
    } catch (error) {
        fallas += 1;
        console.error(`  ✗ ${nombre}: ${error.message}`);
    }
}

const exigir = (condicion, mensaje) => {
    if (!condicion) throw new Error(mensaje);
};

async function rechazado(operacion, codigo = "permission-denied") {
    const error = await operacion.then(
        () => null,
        (e) => e
    );
    exigir(error, "se permitió y debía rechazarse");
    exigir(error.code.includes(codigo), `falló por otro motivo: ${error.code}`);
}

const EMPRESA = "CUENTAS-CORRIENTES/EMPRESA_DE_PRUEBA";
const RETIRO = `${EMPRESA}/retiros/RETIRO-0001`;

(async () => {
    const interno = conectar("interno");
    const externo = conectar("externo"); // sin iniciar sesión

    await comprobar("Rechaza una contraseña incorrecta", () =>
        rechazado(signInWithEmailAndPassword(interno.auth, USUARIO.email, "incorrecta"), "auth/wrong-password")
    );
    await comprobar("Inicia sesión con el usuario de prueba", () =>
        signInWithEmailAndPassword(interno.auth, USUARIO.email, USUARIO.password)
    );
    await comprobar("Lo guardado se lee desde otra conexión", async () => {
        await setDoc(doc(interno.db, "CLIENTES/Cliente99"), { "Razon Social": "Persistencia" });
        const otra = conectar("otra");
        await signInWithEmailAndPassword(otra.auth, USUARIO.email, USUARIO.password);
        const leido = await getDoc(doc(otra.db, "CLIENTES/Cliente99"));
        await deleteApp(otra.app);
        exigir(leido.data()?.["Razon Social"] === "Persistencia", "no se encontró lo guardado");
    });
    await comprobar("Sin sesión no se leen clientes", () => rechazado(getDocs(collection(externo.db, "CLIENTES"))));
    await comprobar("Sin sesión no se escriben clientes", () =>
        rechazado(setDoc(doc(externo.db, "CLIENTES/Intruso"), { a: 1 }))
    );
    await comprobar("Trazabilidad: guarda, actualiza y elimina un pedido", async () => {
        const pedido = doc(interno.db, "PEDIDOS-PROVEEDORES/pedido-de-verificacion");
        await setDoc(pedido, { proveedorNombre: "PROVEEDOR DE MUESTRA", fechaSalida: "2026-01-05", fechaLlegada: null });
        await updateDoc(pedido, { fechaLlegada: "2026-01-09" });
        exigir((await getDoc(pedido)).data().fechaLlegada === "2026-01-09", "no se registró la llegada");
        await deleteDoc(pedido);
        exigir(!(await getDoc(pedido)).exists(), "no se eliminó");
    });
    await comprobar("Sin sesión no se leen proveedores", () =>
        rechazado(getDocs(collection(externo.db, "PROVEEDORES")))
    );
    await comprobar("Sin sesión no se leen ni escriben pedidos de Trazabilidad", async () => {
        await rechazado(getDocs(collection(externo.db, "PEDIDOS-PROVEEDORES")));
        await rechazado(setDoc(doc(externo.db, "PEDIDOS-PROVEEDORES/intruso"), { a: 1 }));
    });
    await comprobar("Sin sesión no se leen ni escriben catálogos de proveedores", async () => {
        await rechazado(getDocs(collection(externo.db, "CATALOGOS-PROVEEDORES")));
        await rechazado(getDocs(collection(externo.db, "CATALOGOS-PROVEEDORES/X/listas/Y/partes")));
        await rechazado(setDoc(doc(externo.db, "CATALOGOS-PROVEEDORES/intruso"), { a: 1 }));
    });
    await comprobar("Sin sesión no se leen ni escriben faltantes", async () => {
        await rechazado(getDocs(collection(externo.db, "FALTANTES-PROVEEDORES")));
        await rechazado(setDoc(doc(externo.db, "FALTANTES-PROVEEDORES/intruso"), { a: 1 }));
    });
    await comprobar("Sin sesión no se leen ni escriben pedidos, condiciones ni numeración", async () => {
        for (const coleccion of ["ORDENES-PROVEEDORES", "CONDICIONES-PROVEEDORES", "CONTADORES-PROVEEDORES", "CONFIGURACION-PROVEEDORES"]) {
            await rechazado(getDocs(collection(externo.db, coleccion)));
            await rechazado(setDoc(doc(externo.db, `${coleccion}/intruso`), { a: 1 }));
        }
    });
    await comprobar("Sin sesión no se listan retiros", () =>
        rechazado(getDocs(collection(externo.db, `${EMPRESA}/retiros`)))
    );
    await comprobar("Sin sesión no se cambia el detalle de un retiro", () =>
        rechazado(updateDoc(doc(externo.db, RETIRO), { items: [] }))
    );
    await comprobar("El QR permite firmar sin sesión un retiro pendiente", async () => {
        exigir((await getDoc(doc(externo.db, RETIRO))).exists(), "no se pudo abrir el retiro");
        const lote = writeBatch(externo.db);
        lote.update(doc(externo.db, RETIRO), {
            firma: "data:image/png;base64,ZmljdGljaW8=",
            estado: "a-facturar",
            fechaCierre: serverTimestamp(),
        });
        lote.update(doc(externo.db, EMPRESA), { retirosAFacturar: increment(1) });
        await lote.commit();
        const empresa = await getDoc(doc(interno.db, EMPRESA));
        exigir(empresa.data().retirosAFacturar === 1, "no se actualizó el contador");
    });
    await comprobar("Un retiro firmado ya no se abre sin sesión", () => rechazado(getDoc(doc(externo.db, RETIRO))));

    console.log(fallas ? `\n${fallas} comprobaciones fallaron.` : "\nTodas las comprobaciones pasaron.");
    process.exit(fallas ? 1 : 0);
})();
