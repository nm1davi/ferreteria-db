import { useMemo, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { guardarLista, idLista } from "../../services/catalogosService";
import { compararListas } from "../../utils/compararListas";
import { contar, textoPrecio, textoVariacion } from "../../utils/preciosLista";
import { notificarError, notificarExito } from "../../utils/notificaciones";

const CAMBIOS_VISIBLES = 10;

const Dato = ({ titulo, valor }) => (
    <div className="dato-lista">
        <dt>{titulo}</dt>
        <dd>{valor}</dd>
    </div>
);

/** Muestra lo leído del PDF. Nada se guarda hasta que se confirma. */
const RevisionLista = ({ catalogo, lectura, archivo, enUso, anteriores, listas, onCerrar }) => {
    const { productos, repetidos } = lectura;
    const [numero, setNumero] = useState(lectura.numero ?? "");
    const [vigencia, setVigencia] = useState(lectura.vigencia ?? "");
    const [guardando, setGuardando] = useState(false);

    const sinPrecio = productos.filter(({ precio }) => precio === null);
    const sinDescripcion = productos.filter(({ descripcion }) => !descripcion).length;
    const comparacion = useMemo(() => compararListas(anteriores, productos), [anteriores, productos]);
    const { cambios } = comparacion;
    // Los extremos: mayores aumentos y, si hay, mayores bajas
    const destacados =
        cambios.length > CAMBIOS_VISIBLES
            ? [...cambios.slice(0, CAMBIOS_VISIBLES - 3), ...cambios.slice(-3)]
            : cambios;

    const numeroLimpio = numero.trim();
    const datosValidos = /^[\w.-]+$/.test(numeroLimpio) && /^\d{4}-\d{2}-\d{2}$/.test(vigencia);
    const yaCargada = datosValidos && listas.some(({ id }) => id === idLista({ vigencia, numero: numeroLimpio }));

    const avisos = [
        comparacion.pareceOtraMarca && `Casi ningún código coincide con la lista en uso. ¿Seguro que es de ${catalogo.marca}?`,
        enUso && vigencia && vigencia < enUso.vigencia && "Es más vieja que la lista en uso.",
        yaCargada && "Esta lista ya estaba cargada: se va a reemplazar.",
        repetidos.length > 0 &&
            `Códigos repetidos en el archivo, queda el primero: ${repetidos.slice(0, 5).join(", ")}${repetidos.length > 5 ? "…" : ""}`,
        sinDescripcion > 0 && `${contar(sinDescripcion, "producto", "productos")} sin descripción.`,
    ].filter(Boolean);

    const confirmar = async (e) => {
        e.preventDefault();
        setGuardando(true);
        try {
            await guardarLista({ ...catalogo, numero: numeroLimpio, vigencia, archivo, productos });
            notificarExito(`Lista de ${catalogo.marca} en uso ✅`);
            onCerrar();
        } catch (error) {
            console.error("Error al guardar la lista:", error);
            notificarError("No se guardó la lista. Revisá la conexión y probá de nuevo 😕");
            setGuardando(false);
        }
    };

    return (
        <form className="panel" onSubmit={confirmar}>
            <div className="panel__cabecera">
                <h2 className="panel__titulo">Revisar la lista de {catalogo.marca}</h2>
            </div>
            <div className="panel__cuerpo revision">
                <p className="revision__ayuda">Todavía no se guardó nada. Archivo: {archivo}</p>

                <div className="revision__campos">
                    <label className="campo">
                        <span className="campo__etiqueta">Número de lista</span>
                        <input className="input" value={numero} onChange={(e) => setNumero(e.target.value)} required />
                    </label>
                    <label className="campo">
                        <span className="campo__etiqueta">Vigente desde</span>
                        <input
                            className="input"
                            type="date"
                            value={vigencia}
                            onChange={(e) => setVigencia(e.target.value)}
                            required
                        />
                    </label>
                </div>

                <dl className="datos-lista">
                    <Dato titulo="Productos leídos" valor={productos.length.toLocaleString("es-AR")} />
                    <Dato titulo="Sin precio" valor={sinPrecio.length} />
                    {enUso && (
                        <>
                            <Dato titulo="Aumentaron" valor={comparacion.aumentos} />
                            <Dato titulo="Bajaron" valor={comparacion.bajas} />
                            <Dato titulo="Nuevos" valor={comparacion.agregados} />
                            <Dato titulo="Ya no figuran" valor={comparacion.quitados} />
                        </>
                    )}
                </dl>

                {avisos.length > 0 && (
                    <ul className="avisos-lista">
                        {avisos.map((aviso) => (
                            <li key={aviso}>
                                <TriangleAlert size={16} />
                                {aviso}
                            </li>
                        ))}
                    </ul>
                )}

                {enUso && cambios.length === 0 && <p>Los precios son iguales a los de la lista en uso.</p>}

                {destacados.length > 0 && (
                    <div>
                        <h3 className="revision__subtitulo">Mayores cambios contra la lista en uso</h3>
                        <ul className="cambios">
                            {destacados.map(({ codigo, familia, descripcion, precio, precioAnterior, variacion }) => (
                                <li key={codigo}>
                                    <span>
                                        {familia} <strong>{descripcion.split("\n")[0]}</strong>
                                        <small>{codigo}</small>
                                    </span>
                                    <span className="cambios__precio">
                                        <strong>{textoVariacion(variacion)}</strong>
                                        <small>
                                            {textoPrecio(precioAnterior)} → {textoPrecio(precio)}
                                        </small>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {sinPrecio.length > 0 && (
                    <details>
                        <summary>Ver los {contar(sinPrecio.length, "producto", "productos")} sin precio</summary>
                        <ul className="cambios">
                            {sinPrecio.map(({ codigo, familia, descripcion }) => (
                                <li key={codigo}>
                                    <span>
                                        {familia} <strong>{descripcion.split("\n")[0]}</strong>
                                        <small>{codigo}</small>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </details>
                )}
            </div>
            <div className="panel__pie">
                <button type="button" className="btn btn--secundario" onClick={onCerrar} disabled={guardando}>
                    Descartar
                </button>
                <button type="submit" className="btn btn--primario" disabled={guardando || !datosValidos}>
                    {guardando ? "Guardando..." : "Usar esta lista"}
                </button>
            </div>
        </form>
    );
};

export default RevisionLista;
