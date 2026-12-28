import { useState } from "react";
import { PackageCheck } from "lucide-react";
import Modal from "../common/Modal";
import { actualizarPedido } from "../../services/pedidosService";
import { formatearFechaIso, validarFechasPedido } from "../../utils/diasHabiles";
import { notificarError, notificarExito } from "../../utils/notificaciones";

/** Registra la fecha de llegada de un pedido (por defecto, hoy). */
const ModalLlegada = ({ pedido, hoy, onCerrar }) => {
    const [fechaLlegada, setFechaLlegada] = useState(hoy);
    const [guardando, setGuardando] = useState(false);

    const guardar = async (e) => {
        e.preventDefault();

        const error = fechaLlegada
            ? validarFechasPedido({ fechaSalida: pedido.fechaSalida, fechaLlegada }, hoy)
            : "Ingresá la fecha de llegada";
        if (error) return notificarError(error);

        setGuardando(true);
        try {
            await actualizarPedido(pedido.id, { fechaLlegada });
            notificarExito("Pedido recibido ✅");
            onCerrar();
        } catch (err) {
            console.error("Error al registrar la llegada:", err);
            notificarError("Error al registrar la llegada 😕");
            setGuardando(false);
        }
    };

    return (
        <Modal icono={<PackageCheck size={24} />} titulo="Registrar llegada" onCerrar={() => !guardando && onCerrar()}>
            <p className="modal__texto">
                <strong>{pedido.proveedorNombre}</strong>, salida {formatearFechaIso(pedido.fechaSalida)}
            </p>
            <form className="pedido-form" onSubmit={guardar}>
                <div className="campo">
                    <label className="campo__etiqueta" htmlFor="fechaLlegada">
                        Fecha de llegada
                    </label>
                    <input
                        id="fechaLlegada"
                        className="input"
                        type="date"
                        min={pedido.fechaSalida}
                        max={hoy}
                        value={fechaLlegada}
                        onChange={(e) => setFechaLlegada(e.target.value)}
                        required
                    />
                </div>
                <div className="modal__acciones">
                    <button type="button" className="btn btn--secundario" onClick={onCerrar} disabled={guardando}>
                        Cancelar
                    </button>
                    <button type="submit" className="btn btn--primario" disabled={guardando}>
                        {guardando ? "Guardando..." : "Confirmar"}
                    </button>
                </div>
            </form>
        </Modal>
    );
};

export default ModalLlegada;
