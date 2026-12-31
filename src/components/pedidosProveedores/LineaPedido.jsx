import { Minus, Pencil, Plus, Trash2 } from "lucide-react";
import CampoNumero from "./CampoNumero";
import NombreFaltante from "./NombreFaltante";
import { textoPrecio } from "../../utils/preciosLista";
import { textoPrecioPor, textoUnidad } from "../../utils/compra";
import { importeLinea, textoCantidad } from "../../utils/valorizacion";

/** Un producto del pedido. Sin `onCantidad` es de solo lectura (pedido enviado). */
const LineaPedido = ({ linea, onSumar, onCantidad, onEditar, onQuitar }) => {
    const { descripcion, precio, cantidad, compra, observaciones, faltantes } = linea;
    const unidad = textoUnidad(linea);
    const nombre = descripcion.split("\n")[0];

    return (
        <li className={`linea${precio === null ? " linea--sin-precio" : ""}`}>
            <div className="linea__datos">
                <NombreFaltante {...linea} />
                <small>
                    {precio === null ? "" : `${textoPrecio(precio)} ${compra ? `por ${textoPrecioPor(compra)}` : "c/u"}`}
                    {faltantes.length > 0 && `${precio === null ? "" : " · "}Faltante`}
                </small>
                {observaciones && <p>{observaciones}</p>}
            </div>

            <div className="linea__cantidad">
                {onCantidad ? (
                    <>
                        {cantidad > 1 ? (
                            <button
                                type="button"
                                className="linea__boton"
                                onClick={() => onSumar(-1)}
                                aria-label={`Restar uno a ${nombre}`}
                            >
                                <Minus size={18} />
                            </button>
                        ) : (
                            <button
                                type="button"
                                className="linea__boton linea__boton--quitar"
                                onClick={onQuitar}
                                aria-label={`Quitar ${nombre}`}
                            >
                                <Trash2 size={17} />
                            </button>
                        )}
                        <CampoNumero
                            valor={cantidad}
                            onCambiar={onCantidad}
                            minimo={0.001}
                            aria-label={`Cantidad de ${nombre}`}
                        />
                        <button
                            type="button"
                            className="linea__boton"
                            onClick={() => onSumar(1)}
                            aria-label={`Sumar uno a ${nombre}`}
                        >
                            <Plus size={18} />
                        </button>
                    </>
                ) : (
                    <strong>{textoCantidad(cantidad)}</strong>
                )}
                {unidad && <span className="linea__unidad">{unidad}</span>}
            </div>

            <strong className="linea__importe">{textoPrecio(importeLinea(linea))}</strong>

            {onEditar && (
                <button
                    type="button"
                    className="btn-icono linea__editar"
                    onClick={onEditar}
                    title="Editar o quitar"
                    aria-label={`Editar ${nombre}`}
                >
                    <Pencil size={18} />
                </button>
            )}
        </li>
    );
};

export default LineaPedido;
