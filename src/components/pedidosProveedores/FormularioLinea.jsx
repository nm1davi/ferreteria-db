import { useState } from "react";
import NombreFaltante from "./NombreFaltante";
import { formatearMoneda } from "../../utils/formato";
import { textoPrecio } from "../../utils/preciosLista";
import { leerImporte, leerNumero, textoCantidad } from "../../utils/valorizacion";
import { notificarError } from "../../utils/notificaciones";

/**
 * Datos de un producto del pedido. El precio solo se escribe cuando la lista no lo trae.
 * `precioLista`: precio del catálogo en centavos, o null.
 */
const FormularioLinea = ({ producto, precioLista = null, inicial, textoGuardar, onGuardar, onCancelar, children }) => {
    const [descripcion, setDescripcion] = useState(producto.descripcion);
    const [cantidad, setCantidad] = useState(inicial.cantidad ? textoCantidad(inicial.cantidad) : "");
    const [unidad, setUnidad] = useState(inicial.unidad ?? "");
    const [observaciones, setObservaciones] = useState(inicial.observaciones ?? "");
    const [precio, setPrecio] = useState(inicial.precio ? formatearMoneda(inicial.precio / 100) : "");
    const [guardando, setGuardando] = useState(false);

    const guardar = async (e) => {
        e.preventDefault();
        const numero = leerNumero(cantidad);
        if (!numero) return notificarError("Ingresá una cantidad mayor que cero");
        const importe = precioLista ?? (precio.trim() ? leerImporte(precio) : null);
        if (precio.trim() && importe === null) return notificarError("Revisá el precio");

        setGuardando(true);
        await onGuardar({
            ...(!producto.codigo && { descripcion: descripcion.trim() }),
            cantidad: numero,
            unidad: unidad.trim(),
            observaciones: observaciones.trim(),
            precio: importe,
        });
        setGuardando(false);
    };

    return (
        <form className="faltante-form" onSubmit={guardar}>
            {producto.codigo ? (
                <NombreFaltante {...producto} />
            ) : (
                <label className="campo">
                    <span className="campo__etiqueta">Producto</span>
                    <input
                        className="input"
                        value={descripcion}
                        onChange={(e) => setDescripcion(e.target.value)}
                        maxLength={200}
                        pattern=".*[\p{L}\p{N}].*"
                        required
                    />
                </label>
            )}
            {children}
            <div className="linea-form__campos">
                <label className="campo">
                    <span className="campo__etiqueta">Cantidad</span>
                    <input
                        className="input"
                        inputMode="decimal"
                        autoComplete="off"
                        value={cantidad}
                        onChange={(e) => setCantidad(e.target.value)}
                        onFocus={(e) => e.target.select()}
                        required
                    />
                </label>
                <label className="campo">
                    <span className="campo__etiqueta">Unidad (opcional)</span>
                    <input
                        className="input"
                        autoComplete="off"
                        value={unidad}
                        onChange={(e) => setUnidad(e.target.value)}
                        placeholder="cajas, metros..."
                        maxLength={40}
                    />
                </label>
            </div>
            {precioLista === null ? (
                <label className="campo">
                    <span className="campo__etiqueta">Precio de lista por unidad (opcional)</span>
                    <input
                        className="input"
                        inputMode="decimal"
                        autoComplete="off"
                        value={precio}
                        onChange={(e) => setPrecio(e.target.value)}
                        placeholder="Sin precio"
                    />
                    <span className="campo__ayuda">Antes del descuento. Si lo dejás vacío, figura sin precio.</span>
                </label>
            ) : (
                <p className="familia__origen">Precio de lista: {textoPrecio(precioLista)}</p>
            )}
            <label className="campo">
                <span className="campo__etiqueta">Observaciones (opcional)</span>
                <input
                    className="input"
                    autoComplete="off"
                    value={observaciones}
                    onChange={(e) => setObservaciones(e.target.value)}
                    maxLength={300}
                />
            </label>
            <div className="faltante-form__acciones">
                <button type="button" className="btn btn--secundario" onClick={onCancelar} disabled={guardando}>
                    Cancelar
                </button>
                <button type="submit" className="btn btn--primario" disabled={guardando}>
                    {textoGuardar}
                </button>
            </div>
        </form>
    );
};

export default FormularioLinea;
