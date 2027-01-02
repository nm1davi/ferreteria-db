import { useDeferredValue, useMemo, useState } from "react";
import { PackageSearch, SearchX } from "lucide-react";
import Buscador from "../common/Buscador";
import EstadoVacio from "../common/EstadoVacio";
import { buscarProductos, prepararIndice } from "../../utils/buscarProductos";
import { origenDe, textoPrecio } from "../../utils/preciosLista";

const EJEMPLOS = ["bocallave hexagonal 1/2", "prolongación 1/2", "allen 1/2", "llave combinada 10", "phillips acrílico"];
const LARGO_MEDIDA = 60;

const Producto = ({ codigo, descripcion, precio }) => {
    const [medida, ...resto] = descripcion.split("\n");
    return (
        <li className="producto">
            <div className="producto__medida">
                {medida}
                {resto.length > 0 && (
                    <details>
                        <summary>Ver detalle</summary>
                        {resto.map((renglon, i) => (
                            <p key={i}>{renglon}</p>
                        ))}
                    </details>
                )}
            </div>
            <span className="producto__codigo">{codigo}</span>
            <span className={`producto__precio${precio === null ? " producto__precio--falta" : ""}`}>
                {textoPrecio(precio)}
            </span>
        </li>
    );
};

/** Busca en las listas en uso. `catalogos`: [{ catalogoId, marca, productos }] */
const BuscadorProductos = ({ catalogos, proveedor }) => {
    const [consulta, setConsulta] = useState("");
    const diferida = useDeferredValue(consulta);
    const indice = useMemo(() => prepararIndice(catalogos), [catalogos]);
    const { familias, hayMas } = useMemo(() => buscarProductos(indice, diferida), [indice, diferida]);

    const renderResultados = () => {
        if (!diferida.trim()) {
            return (
                <EstadoVacio
                    icono={<PackageSearch size={22} />}
                    titulo="Buscá como lo pedís en el mostrador"
                    texto="Producto, medida o código. No hace falta escribirlo igual que en la lista."
                />
            );
        }
        if (!familias.length) {
            return (
                <EstadoVacio
                    icono={<SearchX size={22} />}
                    titulo={`No está en las listas de ${proveedor}`}
                    texto="Probá con menos palabras o con el código."
                />
            );
        }
        return (
            <>
                {familias.map(({ clave, marca, familia, pagina, productos }) => (
                    <section className="familia" key={clave}>
                        <h2 className="familia__titulo">{familia}</h2>
                        <p className="familia__origen">
                            {origenDe({ marca, pagina })}
                        </p>
                        <ul
                            className={`familia__productos${
                                productos.some(({ descripcion }) => descripcion.length > LARGO_MEDIDA)
                                    ? " familia__productos--anchos"
                                    : ""
                            }`}
                        >
                            {productos.map((producto) => (
                                <Producto key={producto.codigo} {...producto} />
                            ))}
                        </ul>
                    </section>
                ))}
                {hayMas && <p className="familia__origen">Hay más resultados. Agregá una medida o una palabra.</p>}
            </>
        );
    };

    return (
        <div className="panel">
            <div className="panel__cuerpo buscador-productos">
                <Buscador valor={consulta} onCambiar={setConsulta} placeholder="Producto, medida o código" />
                {catalogos.some(({ configurable }) => !configurable) && (
                    <div className="sugerencias">
                        {EJEMPLOS.map((ejemplo) => (
                            <button
                                key={ejemplo}
                                type="button"
                                className="sugerencia"
                                onClick={() => setConsulta(ejemplo)}
                            >
                                {ejemplo}
                            </button>
                        ))}
                    </div>
                )}
                <div aria-live="polite">{renderResultados()}</div>
            </div>
        </div>
    );
};

export default BuscadorProductos;
