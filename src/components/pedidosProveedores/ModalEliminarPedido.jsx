import { useState } from "react";
import { Trash2 } from "lucide-react";
import ModalPagina from "./ModalPagina";
import { ESTADO_ORDEN } from "../../constants/ordenes";
import { eliminarOrden, mensajeDeError } from "../../services/ordenesService";
import { fechaDeOrden } from "../../utils/ordenes";
import { contar } from "../../utils/preciosLista";
import { notificarError, notificarExito } from "../../utils/notificaciones";

/** Confirma la eliminación de un pedido. Si ya se envió, pide una segunda confirmación. */
const ModalEliminarPedido = ({ orden, onEliminado, onCerrar }) => {
    const [eliminando, setEliminando] = useState(false);
    const enviado = orden.estado === ESTADO_ORDEN.ENVIADO;
    const [segunda, setSegunda] = useState(false);
    const falta = enviado && !segunda; // todavía hay que confirmar una vez más
    const fueEnviado = enviado || orden.movimientos?.some(({ estado }) => estado === ESTADO_ORDEN.ENVIADO);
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
            titulo={segunda ? "Confirmá otra vez" : enviado ? "¿Eliminar un pedido enviado?" : "¿Eliminar pedido?"}
            onCerrar={() => !eliminando && onCerrar()}
            acciones={
                <>
                    <button className="btn btn--secundario" onClick={onCerrar} disabled={eliminando}>
                        Cancelar
                    </button>
                    {/* Con `key` son dos botones distintos: un doble toque no confirma las dos veces */}
                    <button
                        key={falta ? "continuar" : "eliminar"}
                        className="btn btn--peligro"
                        onClick={falta ? () => setSegunda(true) : confirmar}
                        disabled={eliminando}
                    >
                        {falta ? "Continuar" : eliminando ? "Eliminando..." : segunda ? "Eliminar definitivamente" : "Eliminar"}
                    </button>
                </>
            }
        >
            {segunda ? (
                <p className="modal__texto">
                    Se borra el pedido enviado del <strong>{fechaDeOrden(orden)}</strong> a {orden.proveedorNombre}. No se
                    puede deshacer.
                </p>
            ) : (
                <p className="modal__texto">
                    Pedido del <strong>{fechaDeOrden(orden)}</strong> a {orden.proveedorNombre}, con{" "}
                    {contar(orden.lineas.length, "producto", "productos")}.{" "}
                    {enviado && "Se pierden su detalle y sus precios. "}
                    {faltantes > 0 && `${contar(faltantes, "faltante vuelve", "faltantes vuelven")} a pendientes. `}
                    {fueEnviado && "Si está registrado en Trazabilidad, ese registro no se borra. "}
                    {enviado
                        ? "Si la mercadería ya llegó o está en camino, conviene conservarlo."
                        : "Esta acción no se puede deshacer."}
                </p>
            )}
        </ModalPagina>
    );
};

export default ModalEliminarPedido;
