import { useEffect, useState } from "react";
import { suscribirPedidosSinLlegada } from "../../services/pedidosService";
import { calcularEstadoPedido } from "../../utils/diasHabiles";
import { useHoyArgentina } from "../../utils/useHoyArgentina";
import { ESTADO_PEDIDO } from "../../constants/pedidos";
import "../../styles/pedidos.css";

/** Círculo rojo del menú con la cantidad de pedidos que requieren seguimiento. */
const IndicadorSeguimiento = () => {
    const hoy = useHoyArgentina();
    const [pedidos, setPedidos] = useState([]);

    useEffect(
        () =>
            suscribirPedidosSinLlegada(setPedidos, (error) => {
                console.error("Error al cargar los pedidos sin llegada:", error);
                setPedidos([]);
            }),
        []
    );

    const cantidad = pedidos.filter(
        (pedido) => calcularEstadoPedido(pedido, hoy) === ESTADO_PEDIDO.REQUIERE_SEGUIMIENTO
    ).length;

    if (cantidad === 0) return null;

    return (
        <span className="badge badge--alerta" title="Pedidos que requieren seguimiento">
            {cantidad}
        </span>
    );
};

export default IndicadorSeguimiento;
