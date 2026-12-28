import { ETIQUETA_ESTADO_PEDIDO } from "../../constants/pedidos";

/** Etiqueta de color con el estado de un pedido */
const ChipEstadoPedido = ({ estado }) => (
    <span className={`chip chip--pedido-${estado}`}>{ETIQUETA_ESTADO_PEDIDO[estado]}</span>
);

export default ChipEstadoPedido;
