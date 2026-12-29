import { useEffect, useMemo, useState } from "react";
import { CircleAlert, ClipboardList, Plus, Trash2 } from "lucide-react";
import EstadoVacio from "../common/EstadoVacio";
import Loader from "../common/Loader";
import ChipOrden from "./ChipOrden";
import ModalEliminarPedido from "./ModalEliminarPedido";
import ModalPagina from "./ModalPagina";
import { ESTADO_ORDEN } from "../../constants/ordenes";
import { crearOrden, suscribirOrdenes } from "../../services/ordenesService";
import { textoMomento } from "../../utils/faltantes";
import { agruparPorMes, fechaDeOrden } from "../../utils/ordenes";
import { contar, textoPrecio } from "../../utils/preciosLista";
import { valorizar } from "../../utils/valorizacion";
import { notificarError } from "../../utils/notificaciones";

const Orden = ({ orden, onAbrir, onEliminar }) => {
    const { total, sinPrecio } = valorizar(orden.lineas, orden.condiciones);
    const fecha = fechaDeOrden(orden);
    return (
        <li className="orden-fila">
            <button type="button" className="panel orden" onClick={() => onAbrir(orden.id)}>
                <span className="orden__datos">
                    <strong>{fecha}</strong>
                    <small>
                        {contar(orden.lineas.length, "producto", "productos")}
                        {sinPrecio > 0 && `, ${sinPrecio} sin precio`}
                        {orden.envio
                            ? ` · Enviado ${textoMomento(orden.envio.fecha)}`
                            : ` · Creado ${textoMomento(orden.fechaCreacion)}`}
                    </small>
                </span>
                <span className="orden__total">
                    <ChipOrden estado={orden.estado} />
                    <strong>{textoPrecio(total)}</strong>
                </span>
            </button>
            {orden.estado === ESTADO_ORDEN.EN_PREPARACION && (
                <button
                    type="button"
                    className="btn-icono btn-icono--peligro orden__eliminar"
                    onClick={() => onEliminar(orden)}
                    title="Eliminar pedido"
                    aria-label={`Eliminar el pedido del ${fecha}`}
                >
                    <Trash2 size={18} />
                </button>
            )}
        </li>
    );
};

/** Pedidos de un proveedor, agrupados por mes. */
const Ordenes = ({ proveedor, onAbrir }) => {
    const [ordenes, setOrdenes] = useState(null); // null = cargando
    const [fallo, setFallo] = useState(false);
    const [avisar, setAvisar] = useState(false); // ya hay uno en preparación
    const [aEliminar, setAEliminar] = useState(null);
    const [creando, setCreando] = useState(false);

    useEffect(
        () =>
            suscribirOrdenes(proveedor.id, setOrdenes, (error) => {
                console.error("Error al cargar los pedidos:", error);
                setFallo(true);
            }),
        [proveedor.id]
    );

    const meses = useMemo(() => agruparPorMes(ordenes ?? []), [ordenes]);

    const crear = async () => {
        setCreando(true);
        try {
            onAbrir(await crearOrden(proveedor));
        } catch (error) {
            console.error("Error al crear el pedido:", error);
            notificarError("No se pudo crear el pedido. Revisá la conexión 😕");
            setCreando(false);
        }
    };

    if (fallo) {
        return (
            <EstadoVacio
                icono={<CircleAlert size={22} />}
                titulo="No se pudieron cargar los pedidos"
                texto="Revisá la conexión y volvé a entrar."
            />
        );
    }
    if (!ordenes) {
        return (
            <div className="loader-pantalla">
                <Loader />
            </div>
        );
    }

    const abiertas = ordenes.filter(({ estado }) => estado === ESTADO_ORDEN.EN_PREPARACION);

    return (
        <>
            <button
                type="button"
                className="btn btn--primario ordenes__nuevo"
                onClick={() => (abiertas.length ? setAvisar(true) : crear())}
                disabled={creando}
            >
                <Plus size={18} />
                {creando ? "Creando..." : "Nuevo pedido"}
            </button>

            {meses.length === 0 && (
                <EstadoVacio
                    icono={<ClipboardList size={22} />}
                    titulo="Todavía no hay pedidos"
                    texto="Creá el primero para empezar a cargar productos."
                />
            )}

            {meses.map(({ clave, titulo, ordenes: delMes }) => (
                <section key={clave}>
                    <h2 className="ordenes__mes">{titulo}</h2>
                    <ul className="ordenes">
                        {delMes.map((orden) => (
                            <Orden key={orden.id} orden={orden} onAbrir={onAbrir} onEliminar={setAEliminar} />
                        ))}
                    </ul>
                </section>
            ))}

            {avisar && (
                <ModalPagina
                    icono={<ClipboardList size={24} />}
                    titulo="Ya hay un pedido en preparación"
                    onCerrar={() => !creando && setAvisar(false)}
                >
                    <div className="faltante-form">
                        {abiertas.map((orden) => (
                            <button
                                key={orden.id}
                                type="button"
                                className="btn btn--primario"
                                onClick={() => onAbrir(orden.id)}
                                disabled={creando}
                            >
                                Abrir el del {fechaDeOrden(orden)} ({contar(orden.lineas.length, "producto", "productos")})
                            </button>
                        ))}
                        <button type="button" className="btn btn--secundario" onClick={crear} disabled={creando}>
                            {creando ? "Creando..." : "Crear otro pedido"}
                        </button>
                    </div>
                </ModalPagina>
            )}

            {aEliminar && (
                <ModalEliminarPedido
                    orden={aEliminar}
                    onEliminado={() => setAEliminar(null)}
                    onCerrar={() => setAEliminar(null)}
                />
            )}
        </>
    );
};

export default Ordenes;
