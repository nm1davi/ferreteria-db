// Carga inicial de proveedores: node scripts/seedProveedores.js
// Se puede repetir sin riesgo: los proveedores que ya existen no se modifican.
const admin = require("firebase-admin");
const serviceAccount = require("../serviceAccountKey.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

const proveedores = [
  "ABC",
  "ALAMBRES SAN JUAN",
  "ALCE",
  "ALIAFOR",
  "ANSA",
  "ARIES",
  "ARLIMETAL",
  "BALBICO",
  "BARBUY TEAM",
  "BELLAZI",
  "BESTCHEM",
  "BREMEN",
  "BRIX",
  "BROGAS",
  "BULIT",
  "BULONFER",
  "BURKOOL",
  "CANBER",
  "CANOR",
  "CANTON",
  "CASA NERI",
  "CAVALLERO",
  "CENTRAL-MAC HERRAJES",
  "CERRATEX",
  "COIMFER",
  "COMAFER",
  "CONCORDIA",
  "CORDOBA BULONES",
  "DAYLIGHT",
  "DEBLASI",
  "DEPASCALE",
  "DOMINGUEZ",
  "DTR HERRAJES",
  "EFEPE",
  "EICHLER",
  "ENFER",
  "ENZOMAQ",
  "ERAM",
  "ERPA",
  "EXT.POWER",
  "EXTRA POWER",
  "F G P",
  "FAB HERR",
  "FADECA",
  "FALCONI",
  "FATAN",
  "FCH",
  "FEMA",
  "FULL PLAST",
  "FUMACA",
  "FUNAL",
  "GARCIA",
  "GIABA",
  "GIORDANINO",
  "GRAIS",
  "GRAMTOR",
  "GRUPO DUF",
  "HERRAJES TECHO",
  "IMPERAR",
  "INDUSTRIA SKOTNICA",
  "IVITI",
  "JOLDEN",
  "JULUFER-PRIVE",
  "KALLAY",
  "KLD - GRUPO DUFF",
  "KOSSOY",
  "L&G",
  "LASER",
  "LEADER ART",
  "MA.NA.SA",
  "MANI-PLAST",
  "MERCAR",
  "MET.MOYA",
  "MET NARVAL",
  "MORANO MAQUINARIA",
  "MZA ADEHESIVO",
  "NANT",
  "NAVEGANTE SAN LUIS",
  "NIPLO",
  "NUEVO ENFOQUE",
  "ORVECO",
  "PAM",
  "PARTS",
  "PESKINS",
  "PIRAMIDE",
  "PLASTICAR",
  "PROTEC",
  "RI-AL-PA",
  "RIMAC 1",
  "ROSARIO METALES",
  "RUEDAMAS",
  "RUEDAS HOFER",
  "SC METALURGICA",
  "SEGUTECNICA",
  "SELLADORES - ADHESIVOS",
  "SERENELLI",
  "SET",
  "SIDERAL",
  "SPALENZA",
  "TALLER BAIGORRIA",
  "TALLERES BANFIELD",
  "TORNILLOS ALVEAR",
  "TORRICO",
  "TUBULON",
  "VITOP",
  "ZAPATA GOMA"
];

// Misma regla que src/services/pedidosService.js
const idProveedor = (nombre) => nombre.replace(/%/g, "%25").replace(/\//g, "%2F");

const YA_EXISTE = 6; // código gRPC ALREADY_EXISTS

(async () => {
  let agregados = 0;

  for (const nombre of proveedores) {
    try {
      await db.collection("PROVEEDORES").doc(idProveedor(nombre)).create({
        nombre,
        fechaCreacion: admin.firestore.FieldValue.serverTimestamp()
      });
      agregados++;
    } catch (error) {
      if (error.code !== YA_EXISTE) throw error;
      console.log(`Ya existía → ${nombre}`);
    }
  }

  console.log(`✔ ${agregados} proveedores agregados de ${proveedores.length}.`);
  process.exit(0);
})().catch((error) => {
  console.error("Error al cargar los proveedores:", error);
  process.exit(1);
});
