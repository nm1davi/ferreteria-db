import { useState } from "react";
import { Trash2 } from "lucide-react";
import ModalPagina from "./ModalPagina";
import { eliminarOrden, mensajeDeError } from "../../services/ordenesService";
import { fechaDeOrden } from "../../utils/ordenes";
import { contar } from "../../utils/preciosLista";
import { notificarError, notificarExito } from "../../utils/notificaciones";

/** Confirma la eliminación de un pedido en preparación. */
const ModalEliminarPedido = ({ orden, onEliminado, onCerrar }) => {
    const [eliminando, setEliminando] = useState(false);
    const faltantes = orden.lineas.flatMap((linea) => linea.faltantes).length;

    const confirmar = async () => {
        setEliminando(true);
        try {
            await eliminarOrden(orden);
            notificarExito("Pedido eliminado ✅");
            onEliminado();
        } catch (error) {
            console.error("Error al eliminar el pedido:", error);
            notificarError(mensajeDeError(error, "No se pudo eliminar. Revisá la conexión 😕"));
            setEliminando(false);
        }
    };

    return (
        <ModalPagina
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
                Pedido del <strong>{fechaDeOrden(orden)}</strong> a {orden.proveedorNombre}, con{" "}
                {contar(orden.lineas.length, "producto", "productos")}.{" "}
                {faltantes > 0 &&
                    `${contar(faltantes, "faltante vuelve", "faltantes vuelven")} a pendientes. `}
                Esta acción no se puede deshacer.
            </p>
        </ModalPagina>
    );
};

export default ModalEliminarPedido;
