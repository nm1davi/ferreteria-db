import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CircleAlert } from "lucide-react";
import EstadoVacio from "../../components/common/EstadoVacio";
import Loader from "../../components/common/Loader";
import FichaProveedor from "../../components/pedidosProveedores/FichaProveedor";
import IndiceProveedores from "../../components/pedidosProveedores/IndiceProveedores";
import PedidoAbierto from "../../components/pedidosProveedores/PedidoAbierto";
import { suscribirCondiciones } from "../../services/condicionesService";
import { suscribirProveedores } from "../../services/pedidosService";
import { notificarError } from "../../utils/notificaciones";
import "../../styles/pedidosProveedores.css";

/**
 * Índice de proveedores → ficha del proveedor → pedido.
 * Lo que está abierto queda en la dirección (?proveedor=&seccion= o ?proveedor=&pedido=&revisar=):
 * así se conserva al recargar y funciona el botón de volver del navegador.
 */
const PedidosProveedores = () => {
    const [parametros, setParametros] = useSearchParams();
    const [proveedores, setProveedores] = useState(null); // null = cargando
    const [condiciones, setCondiciones] = useState(null); // proveedorId → condiciones; null = cargando
    const [fallo, setFallo] = useState(false);

    useEffect(
        () =>
            suscribirProveedores(setProveedores, (error) => {
                console.error("Error al cargar los proveedores:", error);
                setFallo(true);
            }),
        []
    );
    useEffect(
        () =>
            suscribirCondiciones(setCondiciones, (error) => {
                console.error("Error al cargar las condiciones comerciales:", error);
                notificarError("Error al cargar las condiciones comerciales 😕");
            }),
        []
    );

    const proveedorId = parametros.get("proveedor");
    const ordenId = parametros.get("pedido");
    const abrirProveedor = (id) => setParametros(id ? { proveedor: id } : {});

    const renderContenido = () => {
        if (ordenId) {
            return (
                <PedidoAbierto
                    key={ordenId}
                    ordenId={ordenId}
                    condiciones={condiciones}
                    revisando={parametros.has("revisar")}
                    onRevisar={(revisar) =>
                        setParametros({
                            ...(proveedorId && { proveedor: proveedorId }),
                            pedido: ordenId,
                            ...(revisar && { revisar: "1" }),
                        })
                    }
                    onVolver={(id = proveedorId) => abrirProveedor(id)}
                />
            );
        }
        if (fallo) {
            return (
                <EstadoVacio
                    icono={<CircleAlert size={22} />}
                    titulo="No se pudieron cargar los proveedores"
                    texto="Revisá la conexión y volvé a entrar."
                />
            );
        }
        if (!proveedores) {
            return (
                <div className="loader-pantalla">
                    <Loader />
                </div>
            );
        }
        const proveedor = proveedores.find(({ id }) => id === proveedorId);
        if (!proveedor) return <IndiceProveedores proveedores={proveedores} onAbrir={abrirProveedor} />;
        return (
            <FichaProveedor
                key={proveedor.id}
                proveedor={proveedor}
                condiciones={condiciones && condiciones[proveedor.id]}
                seccion={parametros.get("seccion")}
                onSeccion={(seccion) => setParametros({ proveedor: proveedor.id, seccion }, { replace: true })}
                onAbrirPedido={(id) => setParametros({ proveedor: proveedor.id, pedido: id })}
            />
        );
    };

    return <div className="pagina">{renderContenido()}</div>;
};

export default PedidosProveedores;
