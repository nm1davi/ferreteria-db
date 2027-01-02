import { esProyectoDePruebas, exigirEntornoSeguro, resolverEntorno, URL_PRODUCCION } from "./entorno";
import { URL_APP_PRODUCCION } from "../constants";

const REAL = { projectId: "proyecto-real", authDomain: "proyecto-real.firebaseapp.com" };
const PRUEBAS = { projectId: "dh-pruebas", authDomain: "dh-pruebas.firebaseapp.com" };
const HOST_PRODUCCION = "ferreteria-db.vercel.app";
const HOST_PREVIEW = "ferreteria-db-git-rama-equipo.vercel.app";

const resolver = (datos) => {
    const base = { nodeEnv: "production", host: HOST_PRODUCCION, ...REAL, ...datos };
    return resolverEntorno({ origen: `https://${base.host}`, ...base });
};

describe("producción", () => {
    test.each([
        ["identificada por Vercel", { vercelEnv: "production" }],
        ["en la dirección única de un despliegue", { vercelEnv: "production", host: "ferreteria-abc-equipo.vercel.app" }],
        ["sin variables de sistema de Vercel", {}],
        ["en un dominio propio", { host: "app.ejemplo.com" }],
        ["aunque se declare otro entorno por error", { vercelEnv: "production", declarado: "desarrollo" }],
    ])("funciona %s", (_, datos) => {
        expect(resolver(datos)).toEqual({
            nombre: "produccion",
            usaEmuladores: false,
            esProduccion: true,
            bloqueo: null,
            urlApp: URL_PRODUCCION,
        });
    });

    test("no arranca con la base de pruebas", () => {
        expect(resolver({ vercelEnv: "production", ...PRUEBAS }).bloqueo).toBeTruthy();
    });
});

describe("fuera de producción", () => {
    test.each([
        ["Preview de Vercel", { vercelEnv: "preview", host: HOST_PREVIEW }],
        ["Preview sin variables de sistema", { host: HOST_PREVIEW }],
        ["compilación abierta en la computadora", { host: "localhost" }],
        ["compilación abierta en la red local", { host: "192.168.0.10" }],
        ["pruebas en la nube desde la computadora", { nodeEnv: "development", declarado: "pruebas", host: "localhost" }],
    ])("%s: bloquea la base real y acepta la de pruebas", (_, datos) => {
        expect(resolver(datos).bloqueo).toBeTruthy();
        expect(resolver({ ...datos, projectId: undefined }).bloqueo).toBeTruthy();
        expect(resolver({ ...datos, ...PRUEBAS, authDomain: REAL.authDomain }).bloqueo).toBeTruthy();

        const conPruebas = resolver({ ...datos, ...PRUEBAS });
        expect(conPruebas.nombre).toBe("pruebas");
        expect(conPruebas.bloqueo).toBeNull();
        expect(conPruebas.urlApp).not.toContain(HOST_PRODUCCION);
    });

    test("npm start usa los emuladores aunque el .env tenga la base real", () => {
        const local = resolver({ nodeEnv: "development", host: "localhost", origen: "http://localhost:3000" });
        expect(local.usaEmuladores).toBe(true);
        expect(local.urlApp).toBe("http://localhost:3000");
    });
});

test("el QR usa la dirección del entorno", () => {
    expect(URL_APP_PRODUCCION).toBe(window.location.origin);
});

test("reconoce solo los proyectos marcados como de pruebas", () => {
    expect(["dh-pruebas", "dh-ferreteria-pruebas", "dh-ferreteria-pruebas-a1b2c"].every(esProyectoDePruebas)).toBe(true);
    expect(["proyecto-real", "pruebas", "dh-pruebas.otro", "", undefined].some(esProyectoDePruebas)).toBe(false);
});

test("el bloqueo corta la carga y muestra el motivo", () => {
    document.body.innerHTML = '<div id="root"></div>';
    expect(() => exigirEntornoSeguro({ bloqueo: "Motivo." })).toThrow("Motivo.");
    expect(document.querySelector('[role="alert"]').textContent).toContain("Motivo.");
    expect(() => exigirEntornoSeguro({ bloqueo: null })).not.toThrow();
});
