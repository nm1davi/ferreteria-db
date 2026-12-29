import { ESTADO_ORDEN, ETIQUETA_ESTADO_ORDEN } from "../../constants/ordenes";

const ChipOrden = ({ estado }) => (
    <span className={`chip ${estado === ESTADO_ORDEN.ENVIADO ? "chip--enviado" : "chip--abierto"}`}>
        {ETIQUETA_ESTADO_ORDEN[estado]}
    </span>
);

export default ChipOrden;
