import CampoNumero from "./CampoNumero";
import { textoPrecio } from "../../utils/preciosLista";
import { condicionesDePedido, PRESUPUESTO, textoCantidad, ubicarEnPresupuesto } from "../../utils/valorizacion";

const sinCentavos = (centavos) => `$ ${Math.round((centavos ?? 0) / 100).toLocaleString("es-AR")}`;

/** Medidor: la franja verde es el rango orientativo y la marca, el total. */
const Presupuesto = ({ total, condiciones }) => {
    const ubicacion = ubicarEnPresupuesto(total, condiciones);
    if (!ubicacion) return null;

    const { presupuestoMinimo, presupuestoMaximo } = condiciones;
    const TEXTO = {
        [PRESUPUESTO.DEBAJO]: `Debajo de ${sinCentavos(presupuestoMinimo)}`,
        [PRESUPUESTO.DENTRO]: `Dentro de ${sinCentavos(presupuestoMinimo)} a ${sinCentavos(presupuestoMaximo)}`,
        [PRESUPUESTO.ENCIMA]: `Supera ${sinCentavos(presupuestoMaximo)}`,
    };
    const escala = presupuestoMaximo * 1.5;
    const posicion = (valor) => `${Math.min(100, ((valor ?? 0) / escala) * 100)}%`;

    return (
        <div className={`presupuesto presupuesto--${ubicacion}`}>
            <small>{TEXTO[ubicacion]}</small>
            <div className="presupuesto__barra" aria-hidden="true">
                <span
                    className="presupuesto__rango"
                    style={{ left: posicion(presupuestoMinimo), right: `calc(100% - ${posicion(presupuestoMaximo)})` }}
                />
                <span className="presupuesto__marca" style={{ left: posicion(total) }} />
            </div>
        </div>
    );
};

/** Subtotal, descuento, IVA y total, siempre a la vista. Sin `onDescuento` es de solo lectura. */
const ResumenPedido = ({ valores, condiciones, presupuesto, onDescuento, children }) => {
    const { subtotal, descontado, neto, iva, total, sinPrecio } = valores;
    return (
        <div className="valorizacion" aria-label="Resumen del pedido">
            <div>
                <small>Subtotal de lista</small>
                <strong>{textoPrecio(subtotal)}</strong>
            </div>
            <div>
                <small id="descuento-pedido">Descuento %</small>
                {onDescuento ? (
                    <CampoNumero
                        valor={condiciones.descuento}
                        onCambiar={onDescuento}
                        maximo={100}
                        aria-labelledby="descuento-pedido"
                    />
                ) : (
                    <strong>{textoCantidad(condiciones.descuento)} %</strong>
                )}
            </div>
            <div>
                <small>Importe descontado</small>
                <strong>{textoPrecio(descontado)}</strong>
            </div>
            <div>
                <small>Subtotal neto sin IVA</small>
                <strong>{textoPrecio(neto)}</strong>
            </div>
            <div>
                <small>IVA {textoCantidad(condicionesDePedido(condiciones).alicuotaIva)} %</small>
                <strong>{textoPrecio(iva)}</strong>
            </div>
            <div className="valorizacion__total">
                <small>
                    {sinPrecio > 0 ? `Total parcial, ${sinPrecio} sin precio, ` : "Total "}
                    IVA incluido
                </small>
                <strong>{textoPrecio(total)}</strong>
            </div>
            <Presupuesto total={total} condiciones={presupuesto} />
            {children}
        </div>
    );
};

export default ResumenPedido;
