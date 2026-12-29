import { useDeferredValue, useMemo, useState } from "react";
import Buscador from "../common/Buscador";
import { buscarProductos } from "../../utils/buscarProductos";
import { origenDe, textoPrecio } from "../../utils/preciosLista";
import { textoCantidad } from "../../utils/valorizacion";

const EJEMPLOS = ["bocallave hexagonal 1/2", "prolongación 1/2", "allen 1/2", "llave combinada 10", "phillips acrílico"];

/**
 * Buscador donde cada medida es un botón.
 * `cantidades`: clave de producto → cantidad ya cargada. `anotados`: claves con un faltante pendiente.
 */
const BuscadorAgregar = ({ indice, inicial = "", cantidades, anotados, onElegir, children }) => {
    const [texto, setTexto] = useState(inicial);
    const consulta = useDeferredValue(texto);
    const { familias, hayMas } = useMemo(() => buscarProductos(indice, consulta), [indice, consulta]);

    return (
        <div className="anotar">
            <Buscador
                valor={texto}
                onCambiar={setTexto}
                placeholder={indice.length ? "Producto, medida o código" : "¿Qué producto?"}
            />
            {!texto.trim() && indice.some(({ configurable }) => !configurable) && (
                <div className="sugerencias">
                    {EJEMPLOS.map((ejemplo) => (
                        <button key={ejemplo} type="button" className="sugerencia" onClick={() => setTexto(ejemplo)}>
                            {ejemplo}
                        </button>
                    ))}
                </div>
            )}
            {children?.(texto.trim().replace(/\s+/g, " ").slice(0, 200))}
            {familias.map(({ clave, catalogoId, marca, familia, pagina, productos }) => (
                <section className="familia" key={clave}>
                    <h3 className="familia__titulo">{familia}</h3>
                    <p className="familia__origen">
                        {origenDe({ marca, pagina })}
                    </p>
                    <div className="anotar__medidas">
                        {productos.map((producto) => {
                            const { codigo, descripcion, precio } = producto;
                            const id = `${catalogoId}|${codigo}`;
                            const cantidad = cantidades?.get(id);
                            return (
                                <button
                                    key={codigo}
                                    type="button"
                                    className={`producto anotar__producto${cantidad ? " anotar__producto--cargado" : ""}`}
                                    onClick={() => onElegir({ ...producto, catalogoId, marca })}
                                >
                                    <span className="producto__medida">{descripcion.split("\n")[0]}</span>
                                    <span className="producto__codigo">{codigo}</span>
                                    <span
                                        className={`producto__precio${precio === null ? " producto__precio--falta" : ""}`}
                                    >
                                        {textoPrecio(precio)}
                                    </span>
                                    {anotados?.has(id) && <span className="anotar__marca">Es un faltante</span>}
                                    {cantidad > 0 && (
                                        <span className="anotar__cantidad" aria-label={`En el pedido: ${cantidad}`}>
                                            {textoCantidad(cantidad)}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </section>
            ))}
            {hayMas && <p className="familia__origen">Hay más resultados. Agregá una medida o una palabra.</p>}
        </div>
    );
};

export default BuscadorAgregar;
