import { useEffect, useMemo, useState } from "react";
import { PROVEEDORES_CON_CATALOGO } from "../constants/catalogos";
import { obtenerProductos, suscribirCatalogos } from "../services/catalogosService";

/**
 * Catálogos de un proveedor.
 *  - `catalogos`: los que tienen un lector propio y los agregados desde la aplicación (`configurable`).
 *  - `enUso`: catalogoId → lista en uso; null mientras carga.
 *  - `cargados`: los que tienen lista en uso, con sus productos; null mientras carga.
 */
export function useCatalogos(proveedorId) {
    const [guardados, setGuardados] = useState(null);
    const [cargados, setCargados] = useState(null);
    const [fallo, setFallo] = useState(false);

    const catalogos = useMemo(() => {
        const propios = PROVEEDORES_CON_CATALOGO.find(({ id }) => id === proveedorId)?.catalogos ?? [];
        const agregados = (guardados ?? []).filter(({ id }) => !propios.some((propio) => propio.id === id));
        return [
            ...propios.map(({ id, marca }) => ({ catalogoId: id, marca, proveedorId })),
            ...agregados
                .map(({ id, marca, formato }) => ({ catalogoId: id, marca, proveedorId, formato, configurable: true }))
                .sort((a, b) => a.marca.localeCompare(b.marca, "es")),
        ];
    }, [guardados, proveedorId]);
    const enUso = useMemo(
        () => guardados && Object.fromEntries(guardados.map(({ id, listaActiva }) => [id, listaActiva])),
        [guardados]
    );

    useEffect(() => {
        if (!proveedorId) return;
        return suscribirCatalogos(proveedorId, setGuardados, (error) => {
            console.error("Error al cargar los catálogos:", error);
            setFallo(true);
        });
    }, [proveedorId]);

    useEffect(() => {
        if (!enUso) return;
        let vigente = true;
        Promise.all(
            catalogos
                .filter(({ catalogoId }) => enUso[catalogoId])
                .map(async (catalogo) => ({
                    ...catalogo,
                    productos: await obtenerProductos(catalogo.catalogoId, enUso[catalogo.catalogoId]),
                }))
        ).then(
            (leidos) => {
                if (!vigente) return;
                setCargados(leidos);
                setFallo(false);
            },
            (error) => {
                if (!vigente) return;
                console.error("Error al cargar los productos:", error);
                setFallo(true);
            }
        );
        return () => {
            vigente = false;
        };
    }, [catalogos, enUso]);

    return { catalogos, enUso, cargados, fallo };
}
