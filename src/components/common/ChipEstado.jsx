import { ESTADO_RETIRO } from "../../constants";

const ETIQUETAS = {
    [ESTADO_RETIRO.ABIERTO]: "Abierto",
    [ESTADO_RETIRO.ESPERANDO_FIRMA]: "Esperando firma",
    [ESTADO_RETIRO.A_FACTURAR]: "A facturar",
    [ESTADO_RETIRO.FACTURADO]: "Facturado",
    [ESTADO_RETIRO.CERRADO]: "Cerrado",
};

/** Etiqueta de color con el estado de un retiro */
const ChipEstado = ({ estado }) => {
    const valor = estado || ESTADO_RETIRO.ABIERTO;
    return <span className={`chip chip--${valor}`}>{ETIQUETAS[valor] ?? valor}</span>;
};

export default ChipEstado;
