import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { nombreUsuario, textoMomento } from "../../utils/faltantes";
import NombreFaltante from "./NombreFaltante";

/**
 * Cantidad y observaciones de un faltante, las dos opcionales.
 * `yaAnotados`: pendientes que pueden ser el mismo producto; avisa pero deja seguir.
 */
const FormularioFaltante = ({ producto, inicial, yaAnotados = [], textoGuardar, onGuardar, onCancelar }) => {
    const [descripcion, setDescripcion] = useState(producto.descripcion);
    const [cantidad, setCantidad] = useState(inicial?.cantidad ?? "");
    const [observaciones, setObservaciones] = useState(inicial?.observaciones ?? "");
    const editaNombre = inicial && !producto.codigo; // solo se corrige lo escrito a mano

    const guardar = (e) => {
        e.preventDefault();
        onGuardar({
            ...(editaNombre && { descripcion: descripcion.trim() }),
            cantidad: cantidad.trim(),
            observaciones: observaciones.trim(),
        });
    };

    return (
        <form className="faltante-form" onSubmit={guardar}>
            {editaNombre ? (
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
            ) : (
                <NombreFaltante {...producto} />
            )}

            {yaAnotados.length > 0 && (
                <div className="avisos-lista" role="status">
                    <p className="faltante-form__aviso">
                        <TriangleAlert size={16} />
                        <strong>{producto.codigo && yaAnotados[0].codigo ? "Ya está anotado" : "Puede que ya esté anotado"}</strong>
                    </p>
                    {yaAnotados.slice(0, 3).map((anotado) => (
                        <div key={anotado.id}>
                            <NombreFaltante {...anotado} />
                            <small>
                                {[
                                    anotado.cantidad && `Cantidad: ${anotado.cantidad}`,
                                    anotado.observaciones,
                                    `${textoMomento(anotado.fechaCreacion)}, ${nombreUsuario(anotado.creadoPor)}`,
                                ]
                                    .filter(Boolean)
                                    .join(" · ")}
                            </small>
                        </div>
                    ))}
                </div>
            )}

            <div className="faltante-form__campos">
                <label className="campo">
                    <span className="campo__etiqueta">Cantidad (opcional)</span>
                    <input
                        className="input"
                        value={cantidad}
                        onChange={(e) => setCantidad(e.target.value)}
                        placeholder="10, 2 cajas..."
                        maxLength={40}
                        autoComplete="off"
                    />
                </label>
                <label className="campo">
                    <span className="campo__etiqueta">Observaciones (opcional)</span>
                    <input
                        className="input"
                        value={observaciones}
                        onChange={(e) => setObservaciones(e.target.value)}
                        placeholder="Lo pidió un cliente, urgente..."
                        maxLength={300}
                        autoComplete="off"
                    />
                </label>
            </div>

            <div className="faltante-form__acciones">
                <button type="button" className="btn btn--secundario" onClick={onCancelar}>
                    Cancelar
                </button>
                <button type="submit" className="btn btn--primario">
                    {yaAnotados.length > 0 ? "Anotar igual" : textoGuardar}
                </button>
            </div>
        </form>
    );
};

export default FormularioFaltante;
