import { useState } from "react";
import { ALICUOTAS_IVA } from "../../constants/ordenes";
import { guardarCondiciones } from "../../services/condicionesService";
import { formatearMoneda } from "../../utils/formato";
import { condicionesDePedido, leerImporte, leerNumero, textoCantidad } from "../../utils/valorizacion";
import { notificarError, notificarExito } from "../../utils/notificaciones";

const textoImporte = (centavos) => (centavos ? formatearMoneda(centavos / 100).replace(/,00$/, "") : "");

/** Descuento, IVA y presupuesto de un proveedor. `onCerrar` y `onGuardar`, solo si está en un pedido. */
const FormularioCondiciones = ({ proveedor, condiciones, onGuardar, onCerrar }) => {
    const [descuento, setDescuento] = useState(textoCantidad(condiciones.descuento));
    const [ivaIncluido, setIvaIncluido] = useState(condiciones.ivaIncluido);
    const [alicuotaIva, setAlicuotaIva] = useState(condicionesDePedido(condiciones).alicuotaIva);
    const [minimo, setMinimo] = useState(textoImporte(condiciones.presupuestoMinimo));
    const [maximo, setMaximo] = useState(textoImporte(condiciones.presupuestoMaximo));
    const [guardando, setGuardando] = useState(false);

    const guardar = async (e) => {
        e.preventDefault();
        const porcentaje = leerNumero(descuento || "0");
        if (porcentaje === null || porcentaje > 100) return notificarError("El descuento va de 0 a 100");
        const presupuestoMinimo = leerImporte(minimo);
        const presupuestoMaximo = leerImporte(maximo);
        if ((minimo.trim() && presupuestoMinimo === null) || (maximo.trim() && presupuestoMaximo === null)) {
            return notificarError("Revisá los importes del presupuesto");
        }
        if ((minimo.trim() && !maximo.trim()) || (presupuestoMaximo ?? Infinity) < (presupuestoMinimo ?? 0)) {
            return notificarError("El presupuesto necesita un máximo mayor que el mínimo");
        }

        setGuardando(true);
        try {
            const nuevas = { descuento: porcentaje, ivaIncluido, alicuotaIva, presupuestoMinimo, presupuestoMaximo };
            await guardarCondiciones(proveedor.id, nuevas);
            await onGuardar?.(nuevas);
            notificarExito(`Condiciones de ${proveedor.nombre} guardadas ✅`);
            onCerrar?.();
        } catch (error) {
            console.error("Error al guardar las condiciones:", error);
            notificarError("Error al guardar las condiciones 😕");
        } finally {
            setGuardando(false);
        }
    };

    return (
        <form className="faltante-form" onSubmit={guardar}>
            <label className="campo">
                <span className="campo__etiqueta">Descuento sobre la lista (%)</span>
                <input
                    className="input"
                    inputMode="decimal"
                    autoComplete="off"
                    value={descuento}
                    onChange={(e) => setDescuento(e.target.value)}
                    onFocus={(e) => e.target.select()}
                />
                <span className="campo__ayuda">Poné 0 si no hace descuento.</span>
            </label>

            <div className="campo">
                <span className="campo__etiqueta" id="iva-incluido">
                    ¿Los precios de lista incluyen IVA?
                </span>
                <div className="segmentado" role="group" aria-labelledby="iva-incluido">
                    {[true, false].map((valor) => (
                        <button
                            key={String(valor)}
                            type="button"
                            aria-pressed={ivaIncluido === valor}
                            className={`segmentado__opcion${ivaIncluido === valor ? " segmentado__opcion--activa" : ""}`}
                            onClick={() => setIvaIncluido(valor)}
                        >
                            {valor ? "Sí" : "No"}
                        </button>
                    ))}
                </div>
            </div>

            <div className="campo">
                <span className="campo__etiqueta" id="alicuota-iva">
                    Alícuota de IVA
                </span>
                <div className="segmentado" role="group" aria-labelledby="alicuota-iva">
                    {ALICUOTAS_IVA.map((valor) => (
                        <button
                            key={valor}
                            type="button"
                            aria-pressed={alicuotaIva === valor}
                            className={`segmentado__opcion${alicuotaIva === valor ? " segmentado__opcion--activa" : ""}`}
                            onClick={() => setAlicuotaIva(valor)}
                        >
                            {textoCantidad(valor)} %
                        </button>
                    ))}
                </div>
            </div>

            <fieldset className="condiciones__presupuesto">
                <legend className="campo__etiqueta">Presupuesto orientativo por pedido (opcional)</legend>
                <label className="campo">
                    <span className="campo__etiqueta">Desde $</span>
                    <input
                        className="input"
                        inputMode="decimal"
                        autoComplete="off"
                        value={minimo}
                        onChange={(e) => setMinimo(e.target.value)}
                    />
                </label>
                <label className="campo">
                    <span className="campo__etiqueta">Hasta $</span>
                    <input
                        className="input"
                        inputMode="decimal"
                        autoComplete="off"
                        value={maximo}
                        onChange={(e) => setMaximo(e.target.value)}
                    />
                </label>
            </fieldset>

            <p className="campo__ayuda">
                {onGuardar
                    ? "Se aplican a este pedido y a los nuevos. Los demás no cambian."
                    : "Se usan en los pedidos nuevos. Los que ya existen no cambian."}
            </p>

            <div className="faltante-form__acciones">
                {onCerrar && (
                    <button type="button" className="btn btn--secundario" onClick={onCerrar} disabled={guardando}>
                        Cancelar
                    </button>
                )}
                <button type="submit" className="btn btn--primario" disabled={guardando}>
                    {guardando ? "Guardando..." : "Guardar"}
                </button>
            </div>
        </form>
    );
};

export default FormularioCondiciones;
