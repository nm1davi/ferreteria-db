/** Carga datos ficticios en los emuladores. Borra antes lo que hubiera en ellos. */
const { admin, PROYECTO, USUARIO } = require("./emuladores");

const { FieldValue } = admin.firestore;
const db = admin.firestore();

const CLIENTES = [
    ["Ferretería Imaginaria SA", 30000000010, 1, "imaginaria@ejemplo.test"],
    ["Construcciones Ficticias SRL", 30000000020, 2, "ficticias@ejemplo.test"],
    ["Taller de Muestra", 20000000030, 3, "taller@ejemplo.test"],
];

const haceDias = (dias) => new Date(Date.now() - dias * 86400000).toISOString().slice(0, 10);

// Trazabilidad: [proveedor, fecha de salida, fecha de llegada]
const PROVEEDORES = ["DISTRIBUIDORA INVENTADA", "PROVEEDOR DE MUESTRA", "TORNILLOS FICTICIOS"];
const PEDIDOS = [
    ["PROVEEDOR DE MUESTRA", haceDias(1), null], // pendiente
    ["TORNILLOS FICTICIOS", haceDias(40), null], // requiere seguimiento
    ["DISTRIBUIDORA INVENTADA", haceDias(30), haceDias(20)], // recibido
];

// Retiro esperando firma, para probar el QR
const RETIRO = {
    estado: "esperando-firma",
    fechaCreacion: FieldValue.serverTimestamp(),
    fechaCierre: null,
    cabeceraGuardada: true,
    senores: "EMPRESA DE PRUEBA",
    quienRetira: "PERSONA FICTICIA",
    destinoDeMaterial: "OBRA DE MUESTRA",
    ordenDeCompra: "OC-0001",
    indice: 0,
    items: [
        {
            id: "1",
            cantidad: 2,
            descripcion: "PRODUCTO DE MUESTRA",
            precioLista: 100,
            precioUnitario: 100,
            precioTotal: 200,
        },
    ],
    totalGeneral: 200,
};

async function sembrar() {
    await fetch(
        `http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROYECTO}/databases/(default)/documents`,
        { method: "DELETE" }
    );
    await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${PROYECTO}/accounts`, {
        method: "DELETE",
        headers: { Authorization: "Bearer owner" },
    });

    await admin.auth().createUser(USUARIO);

    const lote = db.batch();
    CLIENTES.forEach(([razonSocial, cuit, telefono, mail], i) =>
        lote.set(db.doc(`CLIENTES/Cliente${i + 1}`), {
            "Razon Social": razonSocial,
            Cuit: cuit,
            Telefono: telefono,
            Mail: mail,
        })
    );

    const empresa = db.doc("CUENTAS-CORRIENTES/EMPRESA_DE_PRUEBA");
    lote.set(empresa, {
        nombre: "EMPRESA DE PRUEBA",
        contadorRetiros: 1,
        retirosAFacturar: 0,
        fechaCreacion: FieldValue.serverTimestamp(),
    });
    lote.set(db.doc("CUENTAS-CORRIENTES/OTRA_EMPRESA_FICTICIA"), {
        nombre: "OTRA EMPRESA FICTICIA",
        fechaCreacion: FieldValue.serverTimestamp(),
    });
    lote.set(empresa.collection("retiros").doc("RETIRO-0001"), RETIRO);

    PROVEEDORES.forEach((nombre) =>
        lote.set(db.doc(`PROVEEDORES/${nombre}`), { nombre, fechaCreacion: FieldValue.serverTimestamp() })
    );
    PEDIDOS.forEach(([proveedor, fechaSalida, fechaLlegada], i) =>
        lote.set(db.doc(`PEDIDOS-PROVEEDORES/pedido-ficticio-${i + 1}`), {
            proveedorId: proveedor,
            proveedorNombre: proveedor,
            fechaSalida,
            fechaLlegada,
            fechaCreacion: FieldValue.serverTimestamp(),
        })
    );
    await lote.commit();

    console.log(`Datos ficticios listos. Usuario: ${USUARIO.email} · Contraseña: ${USUARIO.password}`);
}

sembrar().catch((error) => {
    console.error(error);
    process.exit(1);
});
