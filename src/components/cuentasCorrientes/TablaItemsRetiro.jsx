import { PackageOpen, Trash2 } from "lucide-react";
import EstadoVacio from "../common/EstadoVacio";
import { formatearMoneda } from "../../utils/formato";

/** Tabla de items cargados en un retiro, con total al pie. */
const TablaItemsRetiro = ({ items, total, onEliminar }) => {
    if (items.length === 0) {
        return (
            <EstadoVacio
                icono={<PackageOpen size={22} />}
                titulo="Todavía no hay ítems"
                texto="Lo que se cargue arriba aparece en esta lista."
            />
        );
    }

    return (
        <div className="tabla-contenedor">
            <table className="tabla tabla-items">
                <thead>
                    <tr>
                        <th className="alinear-centro">Cant.</th>
                        <th>Descripción</th>
                        <th className="alinear-derecha">P. unitario</th>
                        <th className="alinear-derecha">P. total</th>
                        <th>
                            <span className="solo-lectores">Acciones</span>
                        </th>
                    </tr>
                </thead>

                <tbody>
                    {items.map((item) => (
                        <tr key={item.id}>
                            <td className="alinear-centro numero">{item.cantidad}</td>
                            <td className="tabla__principal">{item.descripcion}</td>
                            <td className="alinear-derecha numero tabla__secundario">
                                $ {formatearMoneda(item.precioUnitario)}
                            </td>
                            <td className="alinear-derecha numero">$ {formatearMoneda(item.precioTotal)}</td>
                            <td className="alinear-derecha">
                                <button
                                    className="btn-icono btn-icono--peligro"
                                    onClick={() => onEliminar(item.id)}
                                    title="Quitar ítem"
                                    aria-label={`Quitar ${item.descripcion}`}
                                >
                                    <Trash2 size={16} />
                                </button>
                            </td>
                        </tr>
                    ))}
                </tbody>

                <tfoot>
                    <tr>
                        <td colSpan="3" className="alinear-derecha">
                            Total
                        </td>
                        <td className="alinear-derecha numero">$ {formatearMoneda(total)}</td>
                        <td></td>
                    </tr>
                </tfoot>
            </table>
        </div>
    );
};

export default TablaItemsRetiro;
