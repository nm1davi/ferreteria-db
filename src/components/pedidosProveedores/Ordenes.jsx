import { useEffect, useState } from "react";
import { CircleAlert, ClipboardList, Percent, Plus } from "lucide-react";
import EstadoVacio from "../common/EstadoVacio";
import Loader from "../common/Loader";
import ChipOrden from "./ChipOrden";
import ModalCondiciones from "./ModalCondiciones";
import ModalPagina from "./ModalPagina";
import SelectorProveedor from "./SelectorProveedor";
import { ESTADO_ORDEN } from "../../constants/ordenes";
import { crearOrden, suscribirOrdenes } from "../../services/ordenesService";
import { suscribirProveedores } from "../../services/pedidosService";
import { formatearFecha, timestampADate } from "../../utils/formato";
import { contar, textoPrecio } from "../../utils/preciosLista";
import { valorizar } from "../../utils/valorizacion";
import { notificarError } from "../../utils/notificaciones";

const POR_PAGINA = 50;
const SIN_CANTIDADES = new Map();

const ModalNuevo = ({ proveedores, ordenes, onAbrir, onCerrar }) => {
    const [proveedorId, setProveedorId] = useState("");
    const [creando, setCreando] = useState(false);
    const proveedor = proveedores.find(({ id }) => id === proveedorId);
    const abiertas = ordenes.filter(
        (orden) => orden.proveedorId === proveedorId && orden.estado === ESTADO_ORDEN.EN_PREPARACION
    );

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

    return (
        <ModalPagina icono={<ClipboardList size={24} />} titulo="Nuevo pedido" onCerrar={() => !creando && onCerrar()}>
            <div className="faltante-form">
                <SelectorProveedor
                    proveedores={proveedores}
                    proveedorId={proveedor?.id ?? ""}
                    cantidades={SIN_CANTIDADES}
                    onElegir={setProveedorId}
                />
                {abiertas.length > 0 && (
                    <div className="avisos-lista">
                        <p>Ya hay un pedido en preparación para este proveedor:</p>
                        {abiertas.map(({ id, numero, lineas }) => (
                            <button key={id} type="button" className="btn btn--secundario" onClick={() => onAbrir(id)}>
                                Abrir {numero} ({contar(lineas.length, "producto", "productos")})
                            </button>
                        ))}
                    </div>
                )}
                <div className="faltante-form__acciones">
                    <button type="button" className="btn btn--secundario" onClick={onCerrar} disabled={creando}>
                        Cancelar
                    </button>
                    <button type="button" className="btn btn--primario" onClick={crear} disabled={!proveedor || creando}>
                        {creando ? "Creando..." : "Crear pedido"}
                    </button>
                </div>
            </div>
        </ModalPagina>
    );
};

/** Pedidos en preparación y enviados. `condiciones`: { proveedorId: condiciones } */
const Ordenes = ({ condiciones, onAbrir }) => {
    const [ordenes, setOrdenes] = useState(null); // null = cargando
    const [proveedores, setProveedores] = useState([]);
    const [cantidad, setCantidad] = useState(POR_PAGINA);
    const [fallo, setFallo] = useState(false);
    const [ventana, setVentana] = useState(null); // "nuevo" | "condiciones" | null

    useEffect(
        () =>
            suscribirOrdenes(cantidad, setOrdenes, (error) => {
                console.error("Error al cargar los pedidos:", error);
                setFallo(true);
            }),
        [cantidad]
    );
    useEffect(
        () =>
            suscribirProveedores(setProveedores, (error) => {
                console.error("Error al cargar los proveedores:", error);
                notificarError("Error al cargar los proveedores 😕");
            }),
        []
    );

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

    return (
        <>
            <div className="ordenes__acciones">
                <button type="button" className="btn btn--primario" onClick={() => setVentana("nuevo")}>
                    <Plus size={18} />
                    Nuevo pedido
                </button>
                <button type="button" className="btn btn--secundario" onClick={() => setVentana("condiciones")}>
                    <Percent size={17} />
                    Condiciones comerciales
                </button>
            </div>

            {ordenes.length === 0 ? (
                <EstadoVacio
                    icono={<ClipboardList size={22} />}
                    titulo="Todavía no hay pedidos"
                    texto="Creá el primero para empezar a cargar productos."
                />
            ) : (
                <div className="ordenes">
                    {ordenes.map((orden) => {
                        const { total, sinPrecio } = valorizar(orden.lineas, orden.condiciones);
                        return (
                            <button key={orden.id} type="button" className="panel orden" onClick={() => onAbrir(orden.id)}>
                                <span className="orden__datos">
                                    <strong>{orden.proveedorNombre}</strong>
                                    <small>
                                        {orden.numero} · {formatearFecha(timestampADate(orden.envio?.fecha ?? orden.fechaCreacion))} ·{" "}
                                        {contar(orden.lineas.length, "producto", "productos")}
                                        {sinPrecio > 0 && `, ${sinPrecio} sin precio`}
                                    </small>
                                </span>
                                <span className="orden__total">
                                    <ChipOrden estado={orden.estado} />
                                    <strong>{textoPrecio(total)}</strong>
                                </span>
                            </button>
                        );
                    })}
                    {ordenes.length === cantidad && (
                        <button
                            type="button"
                            className="btn btn--secundario"
                            onClick={() => setCantidad(cantidad + POR_PAGINA)}
                        >
                            Ver más
                        </button>
                    )}
                </div>
            )}

            {ventana === "nuevo" && (
                <ModalNuevo
                    proveedores={proveedores}
                    ordenes={ordenes}
                    onAbrir={onAbrir}
                    onCerrar={() => setVentana(null)}
                />
            )}
            {ventana === "condiciones" && (
                <ModalCondiciones
                    proveedores={proveedores}
                    condiciones={condiciones}
                    onCerrar={() => setVentana(null)}
                />
            )}
        </>
    );
};

export default Ordenes;
