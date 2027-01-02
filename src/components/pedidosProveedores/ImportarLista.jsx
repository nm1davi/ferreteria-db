import { useMemo, useState } from "react";
import { CircleAlert, TriangleAlert } from "lucide-react";
import { idCatalogo } from "../../services/catalogosService";
import { hoyArgentina } from "../../utils/diasHabiles";
import {
    COLUMNA,
    desdoblar,
    evaluarLectura,
    interpretarTabla,
    leerPrecio,
    leerTitulos,
    SUELTOS,
    sugerirFormato,
} from "../../utils/interpretarTabla";
import { contar, textoPrecio } from "../../utils/preciosLista";

const TODAS = "todas";
const FILAS_VISIBLES = 8;
const RENGLONES_VISIBLES = 50;

const OPCIONES_COLUMNA = [
    { valor: "", texto: "No usar" },
    { valor: COLUMNA.CODIGO, texto: "Código" },
    { valor: COLUMNA.DESCRIPCION, texto: "Descripción" },
    { valor: COLUMNA.MEDIDA, texto: "Medida" },
    { valor: COLUMNA.GRUPO, texto: "Rubro o marca" },
    { valor: COLUMNA.PRECIO, texto: "Precio" },
];
const OPCIONES_SUELTOS = [
    { valor: SUELTOS.TITULO, texto: "Títulos de los productos que siguen" },
    { valor: SUELTOS.CONTINUA, texto: "Parte de la descripción de arriba" },
    { valor: SUELTOS.IGNORAR, texto: "Nada importante" },
];

const Opciones = ({ opciones }) =>
    opciones.map(({ valor, texto }) => (
        <option key={valor} value={valor}>
            {texto}
        </option>
    ));

/** Filas a leer: una hoja o, si todas tienen los mismos títulos, todas juntas */
const elegirFilas = (hojas, elegida) =>
    desdoblar(elegida === TODAS ? hojas.flatMap(({ filas }, hoja) => filas.map((fila) => ({ ...fila, hoja }))) : hojas[elegida].filas);

const armarFormato = (hojas, elegida, guardado) => {
    const tabla = elegirFilas(hojas, elegida);
    return { ...tabla, elegida, ...sugerirFormato(tabla.filas, { guardado, desdoblada: tabla.desdoblada }) };
};

/**
 * Indica qué es cada columna de un archivo y muestra cómo quedan los productos. No guarda nada.
 * `catalogo.marca` vacía: es un catálogo nuevo y hay que ponerle nombre.
 */
const ImportarLista = ({ catalogo, hojas, archivo, condiciones, existentes, onListo, onCerrar }) => {
    const [nombre, setNombre] = useState(catalogo.marca || (existentes.length ? "" : catalogo.proveedorNombre));
    const [aceptaRechazados, setAceptaRechazados] = useState(false);
    const guardado = catalogo.formato ?? null;
    const [lectura, setLectura] = useState(() => {
        // Se empieza por la hoja con más renglones
        const mayor = hojas.reduce((mejor, { filas }, i) => (filas.length > hojas[mejor].filas.length ? i : mejor), 0);
        return armarFormato(hojas, mayor, guardado);
    });
    const { filas, elegida, columnas, decimal, sueltos, estructuraDistinta, desdoblada } = lectura;
    const ivaIncluido = condiciones?.ivaIncluido ?? true;

    const titulos = useMemo(() => leerTitulos(filas), [filas]);
    const resultado = useMemo(
        () => interpretarTabla(filas, { columnas, decimal, sueltos }),
        [filas, columnas, decimal, sueltos]
    );
    const { impedimento, avisos } = useMemo(
        () => evaluarLectura(filas, { columnas }, resultado, ivaIncluido),
        [filas, columnas, resultado, ivaIncluido]
    );
    const { productos, rechazados, renglonesSueltos } = resultado;

    const mismosTitulos = useMemo(() => {
        const claves = hojas.map((hoja) => leerTitulos(hoja.filas).join("|"));
        return hojas.length > 1 && /[^|]/.test(claves[0]) && claves.every((clave) => clave === claves[0]);
    }, [hojas]);

    const cambiar = (cambios) => {
        setAceptaRechazados(false);
        setLectura((actual) => ({ ...actual, ...cambios }));
    };
    const cambiarColumna = (indice, rol) => {
        const nuevas = columnas.map((actual, i) => (i === indice ? rol : actual));
        cambiar({ columnas: nuevas });
    };

    const iPrecio = columnas.indexOf(COLUMNA.PRECIO);
    const ejemploPrecio = filas
        .map(({ celdas }) => celdas[iPrecio])
        .find((celda) => typeof celda === "string" && /\d[.,]\d/.test(celda));
    const leido = ejemploPrecio && leerPrecio(ejemploPrecio, decimal);

    const muestra = useMemo(() => {
        const primera = filas.findIndex(({ celdas }) => typeof leerPrecio(celdas[iPrecio] ?? "", decimal) === "number");
        const desde = Math.max(0, primera - 2);
        return filas.slice(desde, desde + FILAS_VISIBLES);
    }, [filas, iPrecio, decimal]);

    const marca = nombre.trim();
    const catalogoId = catalogo.catalogoId ?? idCatalogo(catalogo.proveedorId, marca);
    const nombreUsado =
        !catalogo.catalogoId && existentes.some((existente) => existente.catalogoId === catalogoId);
    const listo =
        !impedimento && /[a-z0-9]/i.test(marca) && !nombreUsado && (!rechazados.length || aceptaRechazados);

    const continuar = (e) => {
        e.preventDefault();
        const { proveedorId } = catalogo;
        onListo({
            catalogo: { proveedorId, catalogoId, marca, formato: { titulos, columnas, decimal, sueltos } },
            lectura: { productos, repetidos: [], numero: hoyArgentina().slice(0, 7), vigencia: hoyArgentina() },
        });
    };

    return (
        <form className="panel" onSubmit={continuar}>
            <div className="panel__cabecera">
                <h2 className="panel__titulo">Indicar qué es cada columna</h2>
            </div>
            <div className="panel__cuerpo revision">
                <p className="revision__ayuda">Todavía no se guardó nada. Archivo: {archivo}</p>
                {estructuraDistinta && (
                    <p className="avisos-lista">
                        Este archivo no tiene las mismas columnas que la última lista. Revisalas con atención.
                    </p>
                )}

                <div className="revision__campos">
                    {!catalogo.catalogoId && (
                        <label className="campo">
                            <span className="campo__etiqueta">Nombre del catálogo</span>
                            <input
                                className="input"
                                value={nombre}
                                maxLength={40}
                                placeholder="Marca o tipo de lista"
                                onChange={(e) => setNombre(e.target.value)}
                                required
                            />
                            {nombreUsado && (
                                <span className="campo__ayuda">Ya existe. Cargá la lista nueva desde ese catálogo.</span>
                            )}
                        </label>
                    )}
                    {hojas.length > 1 && (
                        <label className="campo">
                            <span className="campo__etiqueta">Hoja</span>
                            <select
                                className="select"
                                value={elegida}
                                onChange={(e) => {
                                    const valor = e.target.value;
                                    setAceptaRechazados(false);
                                    setLectura(armarFormato(hojas, valor === TODAS ? TODAS : Number(valor), guardado));
                                }}
                            >
                                {mismosTitulos && <option value={TODAS}>Todas las hojas</option>}
                                {hojas.map((hoja, i) => (
                                    <option key={i} value={i}>
                                        {hoja.nombre}
                                    </option>
                                ))}
                            </select>
                            {elegida !== TODAS && (
                                <span className="campo__ayuda">
                                    El archivo tiene {hojas.length} hojas. Se lee solo esta.
                                </span>
                            )}
                        </label>
                    )}
                </div>

                <div className="tabla-contenedor importar__tabla" tabIndex={0} role="region" aria-label="Muestra del archivo">
                    <table className="tabla">
                        <thead>
                            <tr>
                                {columnas.map((rol, i) => (
                                    <th key={i}>
                                        <select
                                            className={`select importar__rol${rol ? " importar__rol--usada" : ""}`}
                                            value={rol}
                                            onChange={(e) => cambiarColumna(i, e.target.value)}
                                            aria-label={`Qué es la columna ${titulos[i] || i + 1}`}
                                        >
                                            <Opciones opciones={OPCIONES_COLUMNA} />
                                        </select>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {muestra.map(({ celdas }, i) => (
                                <tr key={i}>
                                    {celdas.map((celda, j) => (
                                        <td key={j} className={columnas[j] ? "" : "importar__sin-usar"}>
                                            {j === iPrecio && typeof celda === "number"
                                                ? celda.toLocaleString("es-AR")
                                                : String(celda).slice(0, 80)}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                {desdoblada && (
                    <p className="campo__ayuda">La página trae dos tablas lado a lado. Se leen las dos.</p>
                )}

                <div className="revision__campos">
                    {ejemploPrecio && (
                        <label className="campo">
                            <span className="campo__etiqueta">Los centavos van después de</span>
                            <select className="select" value={decimal} onChange={(e) => cambiar({ decimal: e.target.value })}>
                                <option value=",">Coma: 1.234,50</option>
                                <option value=".">Punto: 1,234.50</option>
                            </select>
                            <span className="campo__ayuda">
                                “{ejemploPrecio.trim()}” {leido ? `es ${textoPrecio(leido)}` : "no se entiende así"}
                            </span>
                        </label>
                    )}
                    {renglonesSueltos.length > 0 && (
                        <label className="campo">
                            <span className="campo__etiqueta">Renglones sin código ni precio ({renglonesSueltos.length})</span>
                            <select className="select" value={sueltos} onChange={(e) => cambiar({ sueltos: e.target.value })}>
                                <Opciones opciones={OPCIONES_SUELTOS} />
                            </select>
                            <span className="campo__ayuda">
                                Por ejemplo:{" "}
                                {renglonesSueltos
                                    .slice(0, 3)
                                    .map(({ texto }) => `“${texto.slice(0, 40)}”`)
                                    .join(", ")}
                            </span>
                        </label>
                    )}
                </div>

                {impedimento ? (
                    <p className="avisos-lista importar__impedimento" role="alert">
                        <CircleAlert size={18} />
                        <span>{impedimento}</span>
                    </p>
                ) : (
                    <div>
                        <h3 className="revision__subtitulo">
                            Así van a quedar: {contar(productos.length, "producto", "productos")}
                        </h3>
                        <ul className="cambios">
                            {[...productos.slice(0, 4), ...productos.slice(4).slice(-2)].map(
                                ({ codigo, familia, descripcion, precio, grupo }) => (
                                    <li key={codigo}>
                                        <span>
                                            {familia} <strong>{descripcion}</strong>
                                            <small>{[codigo, grupo].filter(Boolean).join(" · ")}</small>
                                        </span>
                                        <span className="cambios__precio">
                                            <strong>{textoPrecio(precio)}</strong>
                                        </span>
                                    </li>
                                )
                            )}
                        </ul>
                        <p className="campo__ayuda">
                            Son los primeros y los últimos. Compará algunos con el archivo. Según las condiciones, los precios{" "}
                            {ivaIncluido ? "incluyen IVA" : "son sin IVA"}.
                        </p>
                    </div>
                )}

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

                {rechazados.length > 0 && (
                    <div>
                        <details>
                            <summary>
                                {contar(rechazados.length, "renglón no se importa", "renglones no se importan")}: ver cuáles
                            </summary>
                            <ul className="cambios">
                                {rechazados.slice(0, RENGLONES_VISIBLES).map(({ motivo, texto, pagina }, i) => (
                                    <li key={i}>
                                        <span>
                                            {texto}
                                            <small>
                                                {motivo}
                                                {pagina && `, página ${pagina}`}
                                            </small>
                                        </span>
                                    </li>
                                ))}
                            </ul>
                            {rechazados.length > RENGLONES_VISIBLES && (
                                <p className="campo__ayuda">Se muestran los primeros {RENGLONES_VISIBLES}.</p>
                            )}
                        </details>
                        {!impedimento && (
                            <label className="importar__aceptar">
                                <input
                                    type="checkbox"
                                    checked={aceptaRechazados}
                                    onChange={(e) => setAceptaRechazados(e.target.checked)}
                                />
                                Los revisé: continuar sin esos renglones
                            </label>
                        )}
                    </div>
                )}
            </div>
            <div className="panel__pie">
                <button type="button" className="btn btn--secundario" onClick={onCerrar}>
                    Descartar
                </button>
                <button type="submit" className="btn btn--primario" disabled={!listo}>
                    Continuar
                </button>
            </div>
        </form>
    );
};

export default ImportarLista;
