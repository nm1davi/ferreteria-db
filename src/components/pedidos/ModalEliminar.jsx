import { useState } from "react";
import { Trash2 } from "lucide-react";
import Modal from "../common/Modal";
import { eliminarPedido } from "../../services/pedidosService";
import { formatearFechaIso } from "../../utils/diasHabiles";
import { notificarError, notificarExito } from "../../utils/notificaciones";

/** Pide confirmación antes de eliminar un pedido cargado por error. */
const ModalEliminar = ({ pedido, onCerrar }) => {
    const [eliminando, setEliminando] = useState(false);

    const confirmar = async () => {
        setEliminando(true);
        try {
            await eliminarPedido(pedido.id);
            notificarExito("Pedido eliminado ✅");
            onCerrar();
        } catch (error) {
            console.error("Error al eliminar el pedido:", error);
            notificarError("Error al eliminar el pedido 😕");
            setEliminando(false);
        }
    };

    return (
        <Modal
            icono={<Trash2 size={24} />}
            tono="peligro"
            titulo="¿Eliminar pedido?"
            onCerrar={() => !eliminando && onCerrar()}
            acciones={
                <>
                    <button className="btn btn--secundario" onClick={onCerrar} disabled={eliminando}>
                        Cancelar
                    </button>
                    <button className="btn btn--peligro" onClick={confirmar} disabled={eliminando}>
                        {eliminando ? "Eliminando..." : "Eliminar"}
                    </button>
                </>
            }
        >
            <p className="modal__texto">
                Se va a eliminar el pedido de <strong>{pedido.proveedorNombre}</strong> con salida{" "}
                {formatearFechaIso(pedido.fechaSalida)}. Esta acción no se puede deshacer.
            </p>
        </Modal>
    );
};

export default ModalEliminar;
