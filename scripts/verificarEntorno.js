/**
 * Corre antes de cada `npm run build`. Si Vercel está armando una versión que no es la de
 * producción, exige un proyecto de Firebase de pruebas: así las credenciales reales ni
 * siquiera quedan dentro del archivo generado. Misma regla que src/config/entorno.js.
 */
const { VERCEL_ENV, REACT_APP_FIREBASE_PROJECT_ID: projectId = "" } = process.env;
const esDePruebas = /^[a-z0-9-]+-pruebas(-[a-z0-9]{1,8})?$/.test(projectId);

if (VERCEL_ENV && VERCEL_ENV !== "production" && !esDePruebas) {
    console.error("Compilación detenida: esta versión Preview no tiene configurada la base de pruebas.");
    console.error("Ver docs/entorno-de-pruebas.md");
    process.exit(1);
}

if (VERCEL_ENV === "production" && esDePruebas) {
    console.error("Compilación detenida: producción está configurada con la base de pruebas.");
    process.exit(1);
}
