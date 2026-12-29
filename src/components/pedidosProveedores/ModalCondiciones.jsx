import { useState } from "react";
import { Percent } from "lucide-react";
import ModalPagina from "./ModalPagina";
import { CONDICIONES_INICIALES } from "../../constants/ordenes";
import { guardarCondiciones } from "../../services/condicionesService";
import { formatearMoneda } from "../../utils/formato";
import { leerImporte, leerNumero, textoCantidad } from "../../utils/valorizacion";
import { notificarError, notificarExito } from "../../utils/notificaciones";

const textoImporte = (centavos) => (centavos ? formatearMoneda(centavos / 100).replace(/,00$/, "") : "");

const Formulario = ({ proveedor, condiciones, onCerrar }) => {
    const [descuento, setDescuento] = useState(textoCantidad(condiciones.descuento));
    const [ivaIncluido, setIvaIncluido] = useState(condiciones.ivaIncluido);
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
            await guardarCondiciones(proveedor.id, {
                descuento: porcentaje,
                ivaIncluido,
                presupuestoMinimo,
                presupuestoMaximo,
            });
            notificarExito(`Condiciones de ${proveedor.nombre} guardadas ✅`);
            onCerrar();
        } catch (error) {
            console.error("Error al guardar las condiciones:", error);
            notificarError("Error al guardar las condiciones 😕");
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

            <p className="campo__ayuda">Se usan en los pedidos nuevos. Los que ya existen no cambian.</p>

            <div className="faltante-form__acciones">
                <button type="button" className="btn btn--secundario" onClick={onCerrar} disabled={guardando}>
                    Cancelar
                </button>
                <button type="submit" className="btn btn--primario" disabled={guardando}>
                    {guardando ? "Guardando..." : "Guardar"}
                </button>
            </div>
        </form>
    );
};

/** Condiciones comerciales de un proveedor. Sin `proveedor` fijo, deja elegirlo. */
const ModalCondiciones = ({ proveedor: fijo, proveedores = [], condiciones, onCerrar }) => {
    const [elegidoId, setElegidoId] = useState("");
    const proveedor = fijo ?? proveedores.find(({ id }) => id === elegidoId);

    return (
        <ModalPagina
            icono={<Percent size={24} />}
            titulo={fijo ? `Condiciones de ${fijo.nombre}` : "Condiciones comerciales"}
            onCerrar={onCerrar}
        >
            {!fijo && (
                <div className="faltante-form">
                    <div className="campo">
                        <label className="campo__etiqueta" htmlFor="proveedorCondiciones">
                            Proveedor
                        </label>
                        <select
                            id="proveedorCondiciones"
                            className="select selector-proveedor__select"
                            value={elegidoId}
                            onChange={(e) => setElegidoId(e.target.value)}
                        >
                            <option value="">Elegir proveedor</option>
                            {proveedores.map(({ id, nombre }) => (
                                <option key={id} value={id}>
                                    {nombre}
                                    {condiciones[id] ? ` (${textoCantidad(condiciones[id].descuento)} %)` : ""}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>
            )}
            {proveedor && (
                <Formulario
                    key={proveedor.id}
                    proveedor={proveedor}
                    condiciones={condiciones[proveedor.id] ?? CONDICIONES_INICIALES}
                    onCerrar={onCerrar}
                />
            )}
        </ModalPagina>
    );
};

export default ModalCondiciones;
