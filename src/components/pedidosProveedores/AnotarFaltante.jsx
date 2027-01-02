import { useDeferredValue, useMemo, useRef, useState } from "react";
import { PencilLine } from "lucide-react";
import Buscador from "../common/Buscador";
import FormularioFaltante from "./FormularioFaltante";
import { crearFaltante } from "../../services/faltantesService";
import { buscarProductos } from "../../utils/buscarProductos";
import { buscarYaAnotados } from "../../utils/faltantes";
import { notificarError } from "../../utils/notificaciones";

const TIENE_TEXTO = /[\p{L}\p{N}]/u;

/**
 * Carga rápida: escribir, tocar el producto y confirmar.
 * `indice`: catálogo del proveedor; vacío si no tiene, y entonces todo se anota a mano.
 */
const AnotarFaltante = ({ proveedor, indice, pendientes }) => {
    const contenedor = useRef(null);
    const [texto, setTexto] = useState("");
    const [elegido, setElegido] = useState(null);
    const consulta = useDeferredValue(texto);
    const { familias, hayMas } = useMemo(() => buscarProductos(indice, consulta), [indice, consulta]);
    const codigosAnotados = useMemo(
        () => new Set(pendientes.map(({ catalogoId, codigo }) => `${catalogoId}|${codigo}`)),
        [pendientes]
    );

    const escrito = texto.trim().replace(/\s+/g, " ").slice(0, 200);
    const puedeAnotar = TIENE_TEXTO.test(escrito);

    const volverAEscribir = () => {
        setElegido(null);
        setTimeout(() => contenedor.current?.querySelector("input")?.focus());
    };

    // No espera al servidor: el faltante aparece en la lista como "Guardando" hasta que queda firme
    const guardar = (datos) => {
        crearFaltante(proveedor, elegido, datos).catch((error) => {
            console.error("Error al anotar el faltante:", error);
            notificarError(`No se guardó "${elegido.descripcion.split("\n")[0]}". Volvé a anotarlo 😕`);
        });
        setTexto("");
        volverAEscribir();
    };

    const alEnviar = (e) => {
        e.preventDefault();
        if (puedeAnotar && !buscarProductos(indice, texto).familias.length) setElegido({ descripcion: escrito });
    };

    return (
        <section className="panel" ref={contenedor}>
            <div className="panel__cabecera">
                <h2 className="panel__titulo">Anotar un faltante</h2>
            </div>
            <div className="panel__cuerpo anotar">
                {elegido ? (
                    <FormularioFaltante
                        producto={elegido}
                        yaAnotados={buscarYaAnotados(elegido, pendientes)}
                        textoGuardar="Anotar"
                        onGuardar={guardar}
                        onCancelar={volverAEscribir}
                    />
                ) : (
                    <>
                        <form onSubmit={alEnviar}>
                            <Buscador
                                valor={texto}
                                onCambiar={setTexto}
                                placeholder={indice.length ? "¿Qué falta? Producto, medida o código" : "¿Qué falta?"}
                            />
                        </form>

                        {puedeAnotar && (
                            <button
                                type="button"
                                className="btn btn--secundario anotar__manual"
                                onClick={() => setElegido({ descripcion: escrito })}
                            >
                                <PencilLine size={17} />
                                <span>Anotar “{escrito}” a mano</span>
                            </button>
                        )}

                        {familias.map(({ clave, catalogoId, marca, familia, productos }) => (
                            <section className="familia" key={clave}>
                                <h3 className="familia__titulo">{familia}</h3>
                                <div className="anotar__medidas">
                                    {productos.map(({ codigo, familia: propia, descripcion }) => (
                                        <button
                                            key={codigo}
                                            type="button"
                                            className="producto anotar__producto"
                                            onClick={() =>
                                                setElegido({ catalogoId, marca, codigo, familia: propia, descripcion })
                                            }
                                        >
                                            <span className="producto__medida">{descripcion.split("\n")[0]}</span>
                                            <span className="producto__codigo">{codigo}</span>
                                            {codigosAnotados.has(`${catalogoId}|${codigo}`) && (
                                                <span className="anotar__marca">Ya anotado</span>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            </section>
                        ))}
                        {hayMas && (
                            <p className="familia__origen">Hay más resultados. Agregá una medida o una palabra.</p>
                        )}
                    </>
                )}
            </div>
        </section>
    );
};

export default AnotarFaltante;
