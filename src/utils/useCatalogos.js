import { useEffect, useMemo, useState } from "react";
import { PROVEEDORES_CON_CATALOGO } from "../constants/catalogos";
import { obtenerProductos, suscribirCatalogos } from "../services/catalogosService";

/**
 * Catálogos de un proveedor.
 *  - `catalogos`: los que puede tener; vacío si el sistema todavía no lee sus listas.
 *  - `enUso`: catalogoId → lista en uso; null mientras carga.
 *  - `cargados`: los que tienen lista en uso, con sus productos; null mientras carga.
 */
export function useCatalogos(proveedorId) {
    const [enUso, setEnUso] = useState(null);
    const [cargados, setCargados] = useState(null);
    const [fallo, setFallo] = useState(false);

    const catalogos = useMemo(
        () =>
            (PROVEEDORES_CON_CATALOGO.find(({ id }) => id === proveedorId)?.catalogos ?? []).map(({ id, marca }) => ({
                catalogoId: id,
                marca,
                proveedorId,
            })),
        [proveedorId]
    );

    useEffect(() => {
        if (!catalogos.length) {
            setEnUso({});
            return;
        }
        return suscribirCatalogos(
            proveedorId,
            (leidos) => setEnUso(Object.fromEntries(leidos.map(({ id, listaActiva }) => [id, listaActiva]))),
            (error) => {
                console.error("Error al cargar los catálogos:", error);
                setFallo(true);
            }
        );
    }, [catalogos, proveedorId]);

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
