import { useCallback, useEffect, useMemo, useState } from "react";
import { CircleAlert, Plus, SearchX, Truck } from "lucide-react";
import CabeceraPagina from "../../components/common/CabeceraPagina";
import Buscador from "../../components/common/Buscador";
import EstadoVacio from "../../components/common/EstadoVacio";
import Loader from "../../components/common/Loader";
import FilaPedido from "../../components/pedidos/FilaPedido";
import ModalEliminar from "../../components/pedidos/ModalEliminar";
import ModalLlegada from "../../components/pedidos/ModalLlegada";
import ModalPedido from "../../components/pedidos/ModalPedido";
import { suscribirPedidos, suscribirProveedores } from "../../services/pedidosService";
import { calcularEstadoPedido } from "../../utils/diasHabiles";
import { useHoyArgentina } from "../../utils/useHoyArgentina";
import { notificarError } from "../../utils/notificaciones";
import { ESTADO_PEDIDO } from "../../constants/pedidos";
import "../../styles/pedidos.css";

const TODOS = "todos";

const FILTROS = [
    { valor: TODOS, texto: "Todos" },
    { valor: ESTADO_PEDIDO.REQUIERE_SEGUIMIENTO, texto: "Requieren seguimiento" },
    { valor: ESTADO_PEDIDO.PENDIENTE, texto: "Pendientes" },
    { valor: ESTADO_PEDIDO.RECIBIDO, texto: "Recibidos" },
];

const TrazabilidadPedidos = () => {
    const hoy = useHoyArgentina();
    const [pedidos, setPedidos] = useState(null); // null = cargando
    const [fallo, setFallo] = useState(false);
    const [proveedores, setProveedores] = useState([]);
    const [busqueda, setBusqueda] = useState("");
    const [filtro, setFiltro] = useState(TODOS);
    // Ventana abierta: { tipo: "nuevo" | "editar" | "llegada" | "eliminar", pedido? } | null
    const [ventana, setVentana] = useState(null);

    useEffect(
        () =>
            suscribirPedidos(setPedidos, (error) => {
                console.error("Error al cargar los pedidos:", error);
                setFallo(true);
            }),
        []
    );

    useEffect(
        () =>
            suscribirProveedores(setProveedores, (error) => {
                console.error("Error al cargar los proveedores:", error);
                notificarError("Error al cargar los proveedores 😕");
            }),
        []
    );

    const conEstado = useMemo(
        () => (pedidos ?? []).map((pedido) => ({ ...pedido, estado: calcularEstadoPedido(pedido, hoy) })),
        [pedidos, hoy]
    );

    const visibles = useMemo(() => {
        const texto = busqueda.trim().toLowerCase();
        return conEstado.filter(
            ({ proveedorNombre, estado }) =>
                (filtro === TODOS || estado === filtro) && proveedorNombre.toLowerCase().includes(texto)
        );
    }, [conEstado, busqueda, filtro]);

    const registrarLlegada = useCallback((pedido) => setVentana({ tipo: "llegada", pedido }), []);
    const editar = useCallback((pedido) => setVentana({ tipo: "editar", pedido }), []);
    const eliminar = useCallback((pedido) => setVentana({ tipo: "eliminar", pedido }), []);
    const cerrar = () => setVentana(null);

    const total = conEstado.length;
    const enSeguimiento = conEstado.filter(({ estado }) => estado === ESTADO_PEDIDO.REQUIERE_SEGUIMIENTO).length;

    const descripcion = fallo
        ? "Sin datos"
        : !pedidos
          ? "Cargando..."
          : `${total} ${total === 1 ? "pedido" : "pedidos"}` +
            (enSeguimiento > 0
                ? `, ${enSeguimiento} ${enSeguimiento === 1 ? "requiere" : "requieren"} seguimiento`
                : "");

    const renderContenido = () => {
        if (fallo) {
            return (
                <EstadoVacio
                    icono={<CircleAlert size={22} />}
                    titulo="No se pudieron cargar los pedidos"
                    texto="Revisá la conexión y volvé a entrar."
                />
            );
        }

        if (!pedidos) {
            return (
                <div className="loader-pantalla">
                    <Loader />
                </div>
            );
        }

        if (total === 0) {
            return (
                <EstadoVacio
                    icono={<Truck size={22} />}
                    titulo="Todavía no hay pedidos"
                    texto="Registrá el primero para empezar."
                />
            );
        }

        if (visibles.length === 0) {
            return (
                <EstadoVacio
                    icono={<SearchX size={22} />}
                    titulo="No se encontraron resultados"
                    texto="Ningún pedido coincide con la búsqueda y el estado elegidos."
                />
            );
        }

        return (
            <div className="tabla-contenedor">
                <table className="tabla tabla-pedidos">
                    <thead>
                        <tr>
                            <th>Proveedor</th>
                            <th>Salida</th>
                            <th>Llegada</th>
                            <th>Estado</th>
                            <th className="alinear-derecha">Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {visibles.map((pedido) => (
                            <FilaPedido
                                key={pedido.id}
                                pedido={pedido}
                                onRegistrarLlegada={registrarLlegada}
                                onEditar={editar}
                                onEliminar={eliminar}
                            />
                        ))}
                    </tbody>
                </table>
            </div>
        );
    };

    return (
        <div className="pagina">
            <CabeceraPagina titulo="Trazabilidad de pedidos" descripcion={descripcion}>
                <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Buscar por proveedor" />
                <button className="btn btn--primario" onClick={() => setVentana({ tipo: "nuevo" })}>
                    <Plus size={18} />
                    Nuevo pedido
                </button>
            </CabeceraPagina>

            <div className="segmentado filtro-pedidos" role="group" aria-label="Filtrar por estado">
                {FILTROS.map(({ valor, texto }) => (
                    <button
                        key={valor}
                        type="button"
                        aria-pressed={filtro === valor}
                        className={`segmentado__opcion${filtro === valor ? " segmentado__opcion--activa" : ""}`}
                        onClick={() => setFiltro(valor)}
                    >
                        {texto}
                        {valor === ESTADO_PEDIDO.REQUIERE_SEGUIMIENTO && enSeguimiento > 0 && (
                            <span className="badge badge--alerta">{enSeguimiento}</span>
                        )}
                    </button>
                ))}
            </div>

            <section className="panel">{renderContenido()}</section>

            {ventana?.tipo === "llegada" && <ModalLlegada pedido={ventana.pedido} hoy={hoy} onCerrar={cerrar} />}
            {ventana?.tipo === "eliminar" && <ModalEliminar pedido={ventana.pedido} onCerrar={cerrar} />}
            {(ventana?.tipo === "nuevo" || ventana?.tipo === "editar") && (
                <ModalPedido pedido={ventana.pedido} proveedores={proveedores} hoy={hoy} onCerrar={cerrar} />
            )}
        </div>
    );
};

export default TrazabilidadPedidos;
