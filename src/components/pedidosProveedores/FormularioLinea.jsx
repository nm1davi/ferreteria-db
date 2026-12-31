import { useState } from "react";
import CampoModalidad from "./CampoModalidad";
import NombreFaltante from "./NombreFaltante";
import { PERSONALIZADA, PRECIO_POR } from "../../constants/ordenes";
import { mismaCompra, nombreDePresentacion, textoPrecioPor, textoUnidad } from "../../utils/compra";
import { formatearMoneda } from "../../utils/formato";
import { textoPrecio } from "../../utils/preciosLista";
import { importeLinea, leerImporte, leerNumero, textoCantidad } from "../../utils/valorizacion";
import { notificarError } from "../../utils/notificaciones";

const SIN_MODALIDAD = { modalidad: "", nombre: "", contenido: "", medida: "unidad", precioPor: PRECIO_POR.PRESENTACION };
const aEditar = (compra) =>
    compra
        ? {
              ...compra,
              nombre: compra.nombre ?? "",
              medida: compra.medida ?? "unidad",
              contenido: compra.contenido ? textoCantidad(compra.contenido) : "",
          }
        : SIN_MODALIDAD;

/** Lo que se está escribiendo → lo que se guarda. Sin contenido, el precio solo puede ser por presentación. */
function aCompra({ modalidad, nombre, contenido, medida, precioPor }) {
    if (!modalidad) return null;
    const numero = leerNumero(contenido) || null;
    return {
        modalidad,
        nombre: modalidad === PERSONALIZADA ? nombre.trim() : null,
        contenido: numero,
        medida: numero && medida,
        precioPor: numero ? precioPor : PRECIO_POR.PRESENTACION,
    };
}

/**
 * Datos de un producto del pedido. El precio solo se escribe cuando la lista no lo trae.
 * `precioLista`: precio del catálogo en centavos, o null.
 * `recordada`: su modalidad de compra guardada. `onRecordar(modalidad | null)` la guarda o la olvida.
 */
const FormularioLinea = ({
    producto,
    precioLista = null,
    inicial,
    recordada = null,
    textoGuardar,
    onGuardar,
    onRecordar,
    onCancelar,
    children,
}) => {
    const [descripcion, setDescripcion] = useState(producto.descripcion);
    const [cantidad, setCantidad] = useState(inicial.cantidad ? textoCantidad(inicial.cantidad) : "");
    const [unidad, setUnidad] = useState(inicial.unidad ?? "");
    const [observaciones, setObservaciones] = useState(inicial.observaciones ?? "");
    const [precio, setPrecio] = useState(inicial.precio ? formatearMoneda(inicial.precio / 100) : "");
    const [modalidad, setModalidad] = useState(() => aEditar(inicial.compra));
    const estabaRecordada = Boolean(recordada) && mismaCompra(recordada, inicial.compra);
    const [recordar, setRecordar] = useState(estabaRecordada);
    const [guardando, setGuardando] = useState(false);

    const compra = aCompra(modalidad);
    const numeroActual = leerNumero(cantidad);
    const precioActual = precioLista ?? leerImporte(precio);

    const guardar = async (e) => {
        e.preventDefault();
        const numero = leerNumero(cantidad);
        if (!numero) return notificarError("Ingresá una cantidad mayor que cero");
        const importe = precioLista ?? (precio.trim() ? leerImporte(precio) : null);
        if (precio.trim() && importe === null) return notificarError("Revisá el precio");
        if (compra && modalidad.contenido.trim() && !compra.contenido) {
            return notificarError("El contenido tiene que ser un número mayor que cero");
        }
        if (compra?.nombre === "") return notificarError("Ingresá el nombre de la modalidad");

        setGuardando(true);
        await onGuardar({
            ...(!producto.codigo && { descripcion: descripcion.trim() }),
            cantidad: numero,
            unidad: compra ? "" : unidad.trim(),
            compra,
            observaciones: observaciones.trim(),
            precio: importe,
        });
        if (producto.codigo && recordar && !mismaCompra(recordada, compra)) onRecordar?.(compra);
        if (producto.codigo && !recordar && estabaRecordada) onRecordar?.(null);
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
                    <span className="campo__etiqueta">
                        {compra ? `Cantidad de ${nombreDePresentacion(compra, 2)}` : "Cantidad"}
                    </span>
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
                {!compra && (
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
                )}
            </div>
            <details className="linea-form__modalidad" open={Boolean(inicial.compra) || undefined}>
                <summary>Modalidad de compra (opcional)</summary>
                <div className="faltante-form">
                    {!compra && recordada && (
                        <button type="button" className="btn btn--secundario" onClick={() => setModalidad(aEditar(recordada))}>
                            Usar la recordada: {textoUnidad({ cantidad: 1, compra: recordada })}
                        </button>
                    )}
                    <CampoModalidad valor={modalidad} onCambiar={setModalidad} />
                    {compra && Boolean(numeroActual) && precioActual !== null && (
                        <p className="linea-form__cuenta" role="status">
                            {textoCantidad(numeroActual)} {textoUnidad({ cantidad: numeroActual, compra })}, a{" "}
                            {textoPrecio(precioActual)} por {textoPrecioPor(compra)}:{" "}
                            <strong>
                                {textoPrecio(importeLinea({ precio: precioActual, cantidad: numeroActual, compra }))}
                            </strong>
                        </p>
                    )}
                    {producto.codigo && onRecordar && (compra || estabaRecordada) && (
                        <label className="importar__aceptar">
                            <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />
                            Recordar para los próximos pedidos
                        </label>
                    )}
                </div>
            </details>
            {precioLista === null ? (
                <label className="campo">
                    <span className="campo__etiqueta">Precio de lista por {textoPrecioPor(compra) || "unidad"} (opcional)</span>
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
