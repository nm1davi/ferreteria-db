import { memo } from "react";
import { PackageCheck, Pencil, Trash2 } from "lucide-react";
import ChipEstadoPedido from "./ChipEstadoPedido";
import { formatearFechaIso } from "../../utils/diasHabiles";
import { ESTADO_PEDIDO } from "../../constants/pedidos";

/** Una fila de la tabla de pedidos. */
const FilaPedido = ({ pedido, onRegistrarLlegada, onEditar, onEliminar }) => {
    const { proveedorNombre, fechaSalida, fechaLlegada, estado } = pedido;
    const recibido = estado === ESTADO_PEDIDO.RECIBIDO;

    return (
        <tr className={recibido ? "pedido--recibido" : undefined}>
            <td className="tabla__principal">{proveedorNombre}</td>
            <td className="numero">{formatearFechaIso(fechaSalida)}</td>
            <td className="numero">
                {recibido ? formatearFechaIso(fechaLlegada) : <span className="tabla__secundario">—</span>}
            </td>
            <td>
                <ChipEstadoPedido estado={estado} />
            </td>
            <td>
                <div className="tabla__acciones">
                    {!recibido && (
                        <button
                            type="button"
                            className="btn btn--secundario pedido__llegada"
                            onClick={() => onRegistrarLlegada(pedido)}
                            aria-label={`Registrar llegada de ${proveedorNombre}`}
                            title="Registrar llegada"
                        >
                            <PackageCheck size={17} />
                            <span className="pedido__llegada-texto">Registrar llegada</span>
                        </button>
                    )}
                    <button
                        type="button"
                        className="btn-icono"
                        onClick={() => onEditar(pedido)}
                        title="Editar pedido"
                        aria-label={`Editar pedido de ${proveedorNombre}`}
                    >
                        <Pencil size={17} />
                    </button>
                    <button
                        type="button"
                        className="btn-icono btn-icono--peligro"
                        onClick={() => onEliminar(pedido)}
                        title="Eliminar pedido"
                        aria-label={`Eliminar pedido de ${proveedorNombre}`}
                    >
                        <Trash2 size={17} />
                    </button>
                </div>
            </td>
        </tr>
    );
};

export default memo(FilaPedido);
