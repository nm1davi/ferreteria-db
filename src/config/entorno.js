/**
 * Decide en qué entorno corre la app y si puede conectarse a la base configurada.
 *
 *  - desarrollo: emuladores de Firebase en esta computadora. Ignora las credenciales del .env.
 *  - pruebas:    proyecto de Firebase de pruebas (Preview de Vercel).
 *  - produccion: la app real.
 *
 * Regla de oro: fuera de producción solo se aceptan proyectos cuyo ID esté marcado como de
 * pruebas. Ante cualquier duda la app no se conecta. Ver docs/entorno-de-pruebas.md
 */
export const ENTORNO = Object.freeze({
    DESARROLLO: "desarrollo",
    PRUEBAS: "pruebas",
    PRODUCCION: "produccion",
});

export const URL_PRODUCCION = "https://ferreteria-db.vercel.app";

// Los proyectos "demo-" existen solo en los emuladores: Firebase no los conecta a la nube
export const PROYECTO_EMULADOR = "demo-ferreteria-db";

/** ID terminado en -pruebas, con o sin el sufijo que agrega Firebase (-pruebas-a1b2c) */
export const esProyectoDePruebas = (projectId) => /^[a-z0-9-]+-pruebas(-[a-z0-9]{1,8})?$/.test(projectId || "");

const esHostLocal = (host) => /^(localhost|\[?::1\]?|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);

function detectarEntorno({ nodeEnv, vercelEnv, declarado, host }) {
    if (vercelEnv === "production") return ENTORNO.PRODUCCION;
    if (vercelEnv) return ENTORNO.PRUEBAS; // preview o development
    if (declarado === ENTORNO.PRUEBAS) return ENTORNO.PRUEBAS;
    if (declarado === ENTORNO.DESARROLLO || nodeEnv !== "production") return ENTORNO.DESARROLLO;
    if (esHostLocal(host)) return ENTORNO.PRUEBAS;
    // Otras direcciones de Vercel sin identificar son versiones Preview
    if (host.endsWith(".vercel.app") && host !== new URL(URL_PRODUCCION).host) return ENTORNO.PRUEBAS;
    return ENTORNO.PRODUCCION;
}

function motivoDeBloqueo(nombre, { projectId, authDomain }) {
    if (nombre === ENTORNO.DESARROLLO) return null; // usa emuladores, nunca el .env

    const dePruebas = esProyectoDePruebas(projectId);
    if (nombre === ENTORNO.PRODUCCION) {
        return dePruebas ? "La aplicación real está configurada con la base de pruebas." : null;
    }
    if (!dePruebas) return "Esta versión de prueba no está configurada con una base de pruebas.";
    // Evita mezclar datos de dos proyectos en las variables
    if (authDomain !== `${projectId}.firebaseapp.com`) {
        return "Las variables de Firebase de esta versión de prueba son de proyectos distintos.";
    }
    return null;
}

export function resolverEntorno(datos) {
    const nombre = detectarEntorno(datos);
    return {
        nombre,
        usaEmuladores: nombre === ENTORNO.DESARROLLO,
        esProduccion: nombre === ENTORNO.PRODUCCION,
        bloqueo: motivoDeBloqueo(nombre, datos),
        // El QR de firma: en producción, siempre la app real; en el resto, esta misma versión
        urlApp: nombre === ENTORNO.PRODUCCION ? URL_PRODUCCION : datos.origen,
    };
}

export const entorno = resolverEntorno({
    nodeEnv: process.env.NODE_ENV,
    vercelEnv: process.env.REACT_APP_VERCEL_ENV,
    declarado: process.env.REACT_APP_ENTORNO,
    projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID,
    authDomain: process.env.REACT_APP_FIREBASE_AUTH_DOMAIN,
    host: window.location.hostname,
    origen: window.location.origin,
});

/** Muestra el motivo y corta la carga antes de inicializar Firebase */
export function exigirEntornoSeguro({ bloqueo } = entorno) {
    if (!bloqueo) return;
    const aviso = document.createElement("p");
    aviso.setAttribute("role", "alert");
    aviso.style.cssText = "max-width:34rem;margin:20vh auto;padding:0 1.5rem;font:1.125rem/1.5 system-ui;color:#e7edf7";
    aviso.textContent = `Conexión bloqueada para proteger los datos reales. ${bloqueo}`;
    document.getElementById("root")?.replaceChildren(aviso);
    throw new Error(`Conexión bloqueada: ${bloqueo}`);
}
