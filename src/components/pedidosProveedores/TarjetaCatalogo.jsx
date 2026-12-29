import { useEffect, useRef, useState } from "react";
import { FileUp, Trash2 } from "lucide-react";
import ModalPagina from "./ModalPagina";
import { activarLista, eliminarLista, obtenerProductos, suscribirListas } from "../../services/catalogosService";
import { leerListaPdf } from "../../services/lectorPdfService";
import { formatearFechaIso } from "../../utils/diasHabiles";
import { contar } from "../../utils/preciosLista";
import { notificarError, notificarExito } from "../../utils/notificaciones";

/** Lista en uso de una marca, sus listas anteriores y la carga de una nueva. */
const TarjetaCatalogo = ({ catalogo, enUso, condiciones, onLeida }) => {
    const { catalogoId, marca } = catalogo;
    const selector = useRef(null);
    const [listas, setListas] = useState([]);
    const [avance, setAvance] = useState(null); // texto mientras lee el archivo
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

    const elegirArchivo = async (e) => {
        const archivo = e.target.files[0];
        e.target.value = ""; // permite volver a elegir el mismo
        if (!archivo) return;

        setAvance("Abriendo el archivo...");
        try {
            const lectura = await leerListaPdf(archivo, (n, total) => setAvance(`Leyendo página ${n} de ${total}...`));
            if (!lectura.productos.length) {
                notificarError("No se encontraron productos. ¿Es una lista de precios en PDF?");
                return;
            }
            const anteriores = enUso ? await obtenerProductos(catalogoId, enUso) : [];
            onLeida({ catalogo, lectura, archivo: archivo.name, enUso, anteriores, listas });
        } catch (error) {
            console.error("Error al leer la lista:", error);
            notificarError("No se pudo leer el archivo. Tiene que ser un PDF 😕");
        } finally {
            setAvance(null);
        }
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

    const anteriores = listas.filter(({ id }) => id !== enUso?.id);

    return (
        <section className="panel">
            <div className="panel__cabecera">
                <h2 className="panel__titulo">{marca}</h2>
                {enUso && <span className="chip chip--cerrado">En uso</span>}
            </div>
            <div className="panel__cuerpo tarjeta-catalogo">
                {enUso ? (
                    <div>
                        <p>
                            <strong>Lista N.º {enUso.numero}</strong>, vigente desde {formatearFechaIso(enUso.vigencia)}
                        </p>
                        <p className="familia__origen">
                            {contar(enUso.cantidad, "producto", "productos")}, {enUso.sinPrecio} sin precio.
                            {condiciones && (condiciones.ivaIncluido ? " Precios con IVA incluido." : " Precios sin IVA.")}
                        </p>
                    </div>
                ) : (
                    <p className="familia__origen">Todavía no hay una lista cargada.</p>
                )}

                <input ref={selector} type="file" accept="application/pdf" hidden onChange={elegirArchivo} />
                <button
                    type="button"
                    className={`btn ${enUso ? "btn--secundario" : "btn--primario"}`}
                    onClick={() => selector.current.click()}
                    disabled={avance !== null}
                    aria-label={avance ? undefined : `Cargar lista de ${marca}`}
                >
                    <FileUp size={18} />
                    {avance ?? (enUso ? "Cargar lista nueva" : "Cargar lista")}
                </button>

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
                    titulo="¿Eliminar lista?"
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
                                    ejecutar(() => eliminarLista(catalogoId, aEliminar.id), "Lista eliminada ✅")
                                }
                            >
                                {ocupado ? "Eliminando..." : "Eliminar"}
                            </button>
                        </>
                    }
                >
                    <p className="modal__texto">
                        Se va a eliminar la lista N.º <strong>{aEliminar.numero}</strong> de {marca}. La lista en uso no
                        cambia.
                    </p>
                </ModalPagina>
            )}
        </section>
    );
};

export default TarjetaCatalogo;
