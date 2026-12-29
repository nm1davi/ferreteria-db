import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import CargarArchivo from "./CargarArchivo";
import ModalPagina from "./ModalPagina";
import { ARCHIVOS_DE_TABLA } from "../../constants/catalogos";
import {
    activarLista,
    eliminarCatalogo,
    eliminarLista,
    obtenerProductos,
    suscribirListas,
} from "../../services/catalogosService";
import { leerListaPdf } from "../../services/lectorPdfService";
import { leerTablas } from "../../services/lectorTablasService";
import { formatearFechaIso } from "../../utils/diasHabiles";
import { contar } from "../../utils/preciosLista";
import { notificarError, notificarExito } from "../../utils/notificaciones";

/**
 * Lista en uso de una marca, sus listas anteriores y la carga de una nueva: `onLeida` con el lector propio;
 * `onTabla` si hay que indicar las columnas.
 */
const TarjetaCatalogo = ({ catalogo, enUso, condiciones, onLeida, onTabla }) => {
    const { catalogoId, marca, configurable } = catalogo;
    const [listas, setListas] = useState(null); // null = cargando
    const [aEliminar, setAEliminar] = useState(null);
    const [ocupado, setOcupado] = useState(false);

    useEffect(
        () =>
            suscribirListas(catalogoId, setListas, (error) => {
                console.error("Error al cargar las listas:", error);
                notificarError("Error al cargar las listas 😕");
            }),
        [catalogoId]
    );

    const abrirPdf = async (archivo, avanzar) => {
        const lectura = await leerListaPdf(archivo, (n, total) => avanzar(`Leyendo página ${n} de ${total}...`));
        if (!lectura.productos.length) {
            notificarError("No se encontraron productos. ¿Es una lista de precios en PDF?");
            return;
        }
        const anteriores = enUso ? await obtenerProductos(catalogoId, enUso) : [];
        onLeida({ catalogo, lectura, archivo: archivo.name, enUso, anteriores, listas: listas ?? [] });
    };

    const abrirTabla = async (archivo, avanzar) => {
        const hojas = await leerTablas(archivo, avanzar);
        const anteriores = enUso ? await obtenerProductos(catalogoId, enUso) : [];
        onTabla({ catalogo, hojas, archivo: archivo.name, enUso, anteriores, listas: listas ?? [] });
    };

    const ejecutar = async (accion, exito) => {
        setOcupado(true);
        try {
            await accion();
            notificarExito(exito);
            setAEliminar(null);
        } catch (error) {
            console.error("Error al cambiar la lista:", error);
            notificarError("No se pudo hacer el cambio 😕");
        } finally {
            setOcupado(false);
        }
    };

    const anteriores = (listas ?? []).filter(({ id }) => id !== enUso?.id);
    const eliminaEnUso = Boolean(aEliminar) && aEliminar.id === enUso?.id;

    return (
        <section className="panel">
            <div className="panel__cabecera">
                <h2 className="panel__titulo">{marca}</h2>
                {enUso && <span className="chip chip--cerrado">En uso</span>}
            </div>
            <div className="panel__cuerpo tarjeta-catalogo">
                {enUso ? (
                    <div className="tarjeta-catalogo__en-uso">
                        <p>
                            <strong>Lista N.º {enUso.numero}</strong>, vigente desde {formatearFechaIso(enUso.vigencia)}
                        </p>
                        <p className="familia__origen">
                            {contar(enUso.cantidad, "producto", "productos")}, {enUso.sinPrecio} sin precio.
                            {condiciones && (condiciones.ivaIncluido ? " Precios con IVA incluido." : " Precios sin IVA.")}
                        </p>
                        <button
                            type="button"
                            className="btn-icono btn-icono--peligro"
                            disabled={ocupado}
                            onClick={() => setAEliminar(enUso)}
                            title="Eliminar lista en uso"
                            aria-label={`Eliminar la lista en uso N.º ${enUso.numero}`}
                        >
                            <Trash2 size={17} />
                        </button>
                    </div>
                ) : (
                    <p className="familia__origen">
                        {anteriores.length
                            ? "Ninguna lista en uso. Elegí una de las cargadas."
                            : "Todavía no hay una lista cargada."}
                    </p>
                )}

                <CargarArchivo
                    aceptar={configurable ? ARCHIVOS_DE_TABLA : "application/pdf"}
                    primario={!enUso}
                    etiqueta={`Cargar lista de ${marca}`}
                    alElegir={configurable ? abrirTabla : abrirPdf}
                    errorGenerico={
                        configurable ? "No se pudo leer el archivo 😕" : "No se pudo leer el archivo. Tiene que ser un PDF 😕"
                    }
                >
                    {enUso ? "Cargar lista nueva" : "Cargar lista"}
                </CargarArchivo>
                {configurable && listas?.length === 0 && (
                    <button
                        type="button"
                        className="btn btn--secundario"
                        disabled={ocupado}
                        onClick={() => ejecutar(() => eliminarCatalogo(catalogoId), "Catálogo quitado ✅")}
                    >
                        Quitar catálogo vacío
                    </button>
                )}

                {anteriores.length > 0 && (
                    <div>
                        <h3 className="revision__subtitulo">Otras listas cargadas</h3>
                        <ul className="cambios">
                            {anteriores.map((lista) => (
                                <li key={lista.id}>
                                    <span>
                                        N.º {lista.numero}
                                        <small>Desde {formatearFechaIso(lista.vigencia)}</small>
                                    </span>
                                    <span className="tarjeta-catalogo__acciones">
                                        <button
                                            type="button"
                                            className="btn btn--secundario"
                                            disabled={ocupado}
                                            onClick={() =>
                                                ejecutar(() => activarLista(catalogoId, lista.id), "Lista en uso ✅")
                                            }
                                        >
                                            Usar
                                        </button>
                                        <button
                                            type="button"
                                            className="btn-icono btn-icono--peligro"
                                            disabled={ocupado}
                                            onClick={() => setAEliminar(lista)}
                                            title="Eliminar lista"
                                            aria-label={`Eliminar la lista N.º ${lista.numero}`}
                                        >
                                            <Trash2 size={17} />
                                        </button>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>

            {aEliminar && (
                <ModalPagina
                    icono={<Trash2 size={24} />}
                    tono="peligro"
                    titulo={eliminaEnUso ? "¿Eliminar la lista en uso?" : "¿Eliminar lista?"}
                    onCerrar={() => !ocupado && setAEliminar(null)}
                    acciones={
                        <>
                            <button className="btn btn--secundario" onClick={() => setAEliminar(null)} disabled={ocupado}>
                                Cancelar
                            </button>
                            <button
                                className="btn btn--peligro"
                                disabled={ocupado}
                                onClick={() =>
                                    ejecutar(
                                        () => eliminarLista(catalogoId, aEliminar.id, eliminaEnUso),
                                        "Lista eliminada ✅"
                                    )
                                }
                            >
                                {ocupado ? "Eliminando..." : "Eliminar"}
                            </button>
                        </>
                    }
                >
                    <p className="modal__texto">
                        Se va a eliminar la lista N.º <strong>{aEliminar.numero}</strong> de {marca}.{" "}
                        {eliminaEnUso
                            ? `Sus ${contar(aEliminar.cantidad, "producto deja", "productos dejan")} de estar disponibles para buscar y agregar a pedidos, hasta que ${
                                  anteriores.length ? "actives otra de las listas cargadas" : "cargues otra lista"
                              }. `
                            : "La lista en uso no cambia. "}
                        Los pedidos y faltantes ya cargados conservan sus códigos, descripciones y precios.
                    </p>
                </ModalPagina>
            )}
        </section>
    );
};

export default TarjetaCatalogo;
