import { useEffect, useState } from "react";
import { CircleCheck, History, Pencil, RotateCcw, Trash2 } from "lucide-react";
import EstadoVacio from "../common/EstadoVacio";
import FormularioFaltante from "./FormularioFaltante";
import ModalPagina from "./ModalPagina";
import NombreFaltante from "./NombreFaltante";
import { ESTADO_FALTANTE } from "../../constants/faltantes";
import {
    actualizarFaltante,
    descartarFaltante,
    recuperarFaltante,
    suscribirHistorial,
} from "../../services/faltantesService";
import { nombreUsuario, textoMomento } from "../../utils/faltantes";
import { notificarError, notificarExito } from "../../utils/notificaciones";

const ETIQUETA = { [ESTADO_FALTANTE.ATENDIDO]: "Atendido", [ESTADO_FALTANTE.DESCARTADO]: "Descartado" };

const Faltante = ({ faltante, children }) => {
    const { cantidad, observaciones, creadoPor, fechaCreacion, sinGuardar, estado, movimientos, pedidoId, pedidoFecha } = faltante;
    const cierre = estado === ESTADO_FALTANTE.PENDIENTE ? null : movimientos.at(-1);
    return (
        <li className="faltante">
            <div className="faltante__datos">
                <NombreFaltante {...faltante} />
                {cantidad && <p>Cantidad: {cantidad}</p>}
                {observaciones && <p>{observaciones}</p>}
                <small>
                    {sinGuardar ? "Guardando..." : `${textoMomento(fechaCreacion)}, ${nombreUsuario(creadoPor)}`}
                </small>
                {cierre && (
                    <small>
                        {ETIQUETA[estado]} el {textoMomento(cierre.fecha)}, {nombreUsuario(cierre.usuario)}
                        {cierre.motivo && `: ${cierre.motivo}`}
                    </small>
                )}
            </div>
            <div className="faltante__acciones">
                {pedidoId && !cierre ? (
                    <span className="chip chip--abierto">
                        {pedidoFecha ? `En el pedido del ${pedidoFecha}` : "En un pedido"}
                    </span>
                ) : (
                    children
                )}
            </div>
        </li>
    );
};

/** Faltantes de un proveedor: los pendientes y el historial de atendidos y descartados. */
const ListaFaltantes = ({ proveedor, pendientes }) => {
    const [verHistorial, setVerHistorial] = useState(false);
    const [historial, setHistorial] = useState(null); // null = cargando
    const [ventana, setVentana] = useState(null); // { tipo: "editar" | "descartar", faltante }
    const [motivo, setMotivo] = useState("");

    useEffect(() => {
        if (!verHistorial) return;
        setHistorial(null);
        return suscribirHistorial(proveedor.id, setHistorial, (error) => {
            console.error("Error al cargar el historial:", error);
            notificarError("Error al cargar el historial 😕");
        });
    }, [verHistorial, proveedor.id]);

    const cerrar = () => setVentana(null);

    const ejecutar = async (operacion, exito) => {
        cerrar();
        try {
            await operacion;
            notificarExito(exito);
        } catch (error) {
            console.error("Error al actualizar el faltante:", error);
            notificarError("No se pudo guardar el cambio 😕");
        }
    };

    const renderLista = () => {
        if (verHistorial) {
            if (!historial) return <p className="familia__origen">Cargando...</p>;
            if (!historial.length) {
                return <EstadoVacio icono={<History size={22} />} titulo="Todavía no hay historial" />;
            }
            return (
                <ul className="faltantes">
                    {historial.map((faltante) => (
                        <Faltante key={faltante.id} faltante={faltante}>
                            {faltante.estado === ESTADO_FALTANTE.DESCARTADO && (
                                <button
                                    type="button"
                                    className="btn btn--secundario"
                                    onClick={() => ejecutar(recuperarFaltante(faltante.id), "Volvió a pendientes ✅")}
                                >
                                    <RotateCcw size={16} />
                                    Recuperar
                                </button>
                            )}
                        </Faltante>
                    ))}
                </ul>
            );
        }
        if (!pendientes.length) {
            return <EstadoVacio icono={<CircleCheck size={22} />} titulo="No hay faltantes pendientes" />;
        }
        return (
            <ul className="faltantes">
                {pendientes.map((faltante) => (
                    <Faltante key={faltante.id} faltante={faltante}>
                        <button
                            type="button"
                            className="btn-icono"
                            onClick={() => setVentana({ tipo: "editar", faltante })}
                            title="Editar"
                            aria-label={`Editar ${faltante.descripcion}`}
                        >
                            <Pencil size={18} />
                        </button>
                        <button
                            type="button"
                            className="btn-icono btn-icono--peligro"
                            onClick={() => {
                                setMotivo("");
                                setVentana({ tipo: "descartar", faltante });
                            }}
                            title="Descartar"
                            aria-label={`Descartar ${faltante.descripcion}`}
                        >
                            <Trash2 size={18} />
                        </button>
                    </Faltante>
                ))}
            </ul>
        );
    };

    return (
        <section className="panel">
            <div className="panel__cabecera faltantes__cabecera">
                <h2 className="panel__titulo">Faltantes</h2>
                <div className="segmentado" role="group" aria-label="Ver faltantes">
                    {[false, true].map((valor) => (
                        <button
                            key={String(valor)}
                            type="button"
                            aria-pressed={verHistorial === valor}
                            className={`segmentado__opcion${verHistorial === valor ? " segmentado__opcion--activa" : ""}`}
                            onClick={() => setVerHistorial(valor)}
                        >
                            {valor ? "Historial" : `Pendientes (${pendientes.length})`}
                        </button>
                    ))}
                </div>
            </div>
            <div className="panel__cuerpo">{renderLista()}</div>

            {ventana?.tipo === "editar" && (
                <ModalPagina icono={<Pencil size={24} />} titulo="Editar faltante" onCerrar={cerrar}>
                    <FormularioFaltante
                        producto={ventana.faltante}
                        inicial={ventana.faltante}
                        textoGuardar="Guardar"
                        onGuardar={(datos) =>
                            ejecutar(actualizarFaltante(ventana.faltante.id, datos), "Faltante actualizado ✅")
                        }
                        onCancelar={cerrar}
                    />
                </ModalPagina>
            )}

            {ventana?.tipo === "descartar" && (
                <ModalPagina icono={<Trash2 size={24} />} tono="peligro" titulo="¿Descartar faltante?" onCerrar={cerrar}>
                    <form
                        className="faltante-form"
                        onSubmit={(e) => {
                            e.preventDefault();
                            ejecutar(descartarFaltante(ventana.faltante.id, motivo.trim()), "Faltante descartado ✅");
                        }}
                    >
                        <NombreFaltante {...ventana.faltante} />
                        <p className="familia__origen">Sale de pendientes y queda en el historial.</p>
                        <label className="campo">
                            <span className="campo__etiqueta">Motivo (opcional)</span>
                            <input
                                className="input"
                                value={motivo}
                                onChange={(e) => setMotivo(e.target.value)}
                                maxLength={200}
                                autoComplete="off"
                            />
                        </label>
                        <div className="faltante-form__acciones">
                            <button type="button" className="btn btn--secundario" onClick={cerrar}>
                                Cancelar
                            </button>
                            <button type="submit" className="btn btn--peligro">
                                Descartar
                            </button>
                        </div>
                    </form>
                </ModalPagina>
            )}
        </section>
    );
};

export default ListaFaltantes;
