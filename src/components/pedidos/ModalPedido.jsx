import { useState } from "react";
import { Pencil, Plus, Truck } from "lucide-react";
import Modal from "../common/Modal";
import {
    actualizarPedido,
    crearPedido,
    crearProveedor,
    normalizarNombreProveedor,
} from "../../services/pedidosService";
import { validarFechasPedido } from "../../utils/diasHabiles";
import { notificarError, notificarExito } from "../../utils/notificaciones";

/**
 * Alta y edición de un pedido. Sin `pedido` es un alta.
 * Al editar se puede corregir también la llegada; si se borra, el pedido vuelve a quedar sin recibir.
 */
const ModalPedido = ({ pedido, proveedores, hoy, onCerrar }) => {
    const [proveedor, setProveedor] = useState(
        pedido ? { id: pedido.proveedorId, nombre: pedido.proveedorNombre } : null
    );
    const [fechaSalida, setFechaSalida] = useState(pedido?.fechaSalida ?? hoy);
    const [fechaLlegada, setFechaLlegada] = useState(pedido?.fechaLlegada ?? "");
    const [nombreNuevo, setNombreNuevo] = useState(null); // null = no se está agregando un proveedor
    const [guardando, setGuardando] = useState(false);

    // El elegido puede no estar todavía en la lista (recién agregado)
    const opciones =
        proveedor && !proveedores.some(({ id }) => id === proveedor.id) ? [proveedor, ...proveedores] : proveedores;

    const agregarProveedor = async () => {
        if (!/[\p{L}\p{N}]/u.test(nombreNuevo)) return notificarError("Ingresá el nombre del proveedor");

        setGuardando(true);
        try {
            const { id, nombre, creado } = await crearProveedor(nombreNuevo);
            setProveedor({ id, nombre });
            setNombreNuevo(null);
            notificarExito(creado ? `Proveedor "${nombre}" agregado ✅` : `"${nombre}" ya existía: quedó seleccionado`);
        } catch (error) {
            console.error("Error al agregar el proveedor:", error);
            notificarError("Error al agregar el proveedor 😕");
        } finally {
            setGuardando(false);
        }
    };

    const guardar = async (e) => {
        e.preventDefault();
        if (nombreNuevo !== null) return agregarProveedor(); // Enter en el campo del proveedor nuevo
        if (!proveedor) return notificarError("Seleccioná un proveedor");

        const error = validarFechasPedido({ fechaSalida, fechaLlegada }, hoy);
        if (error) return notificarError(error);

        const datos = {
            proveedorId: proveedor.id,
            proveedorNombre: proveedor.nombre,
            fechaSalida,
            fechaLlegada: fechaLlegada || null,
        };

        setGuardando(true);
        try {
            if (pedido) {
                // Solo lo que cambió, para no pisar lo que otro usuario haya cargado mientras tanto
                const cambios = Object.fromEntries(
                    Object.entries(datos).filter(([campo, valor]) => valor !== pedido[campo])
                );
                if (Object.keys(cambios).length > 0) await actualizarPedido(pedido.id, cambios);
                notificarExito("Pedido actualizado ✅");
            } else {
                await crearPedido(datos);
                notificarExito("Pedido registrado ✅");
            }
            onCerrar();
        } catch (err) {
            console.error("Error al guardar el pedido:", err);
            notificarError("Error al guardar el pedido 😕");
            setGuardando(false);
        }
    };

    return (
        <Modal
            icono={pedido ? <Pencil size={24} /> : <Truck size={24} />}
            titulo={pedido ? "Editar pedido" : "Nuevo pedido"}
            onCerrar={() => !guardando && onCerrar()}
        >
            <form className="pedido-form" onSubmit={guardar}>
                {nombreNuevo === null ? (
                    <div className="campo">
                        <label className="campo__etiqueta" htmlFor="proveedor">
                            Proveedor
                        </label>
                        <select
                            id="proveedor"
                            className="select pedido-form__select"
                            value={proveedor?.id ?? ""}
                            onChange={(e) => setProveedor(opciones.find(({ id }) => id === e.target.value) ?? null)}
                            required
                        >
                            <option value="" disabled>
                                Seleccionar proveedor
                            </option>
                            {opciones.map(({ id, nombre }) => (
                                <option key={id} value={id}>
                                    {nombre}
                                </option>
                            ))}
                        </select>
                        <button
                            type="button"
                            className="enlace pedido-form__enlace"
                            onClick={() => setNombreNuevo("")}
                            disabled={guardando}
                        >
                            <Plus size={15} />
                            Agregar proveedor
                        </button>
                    </div>
                ) : (
                    <div className="campo">
                        <label className="campo__etiqueta" htmlFor="proveedorNuevo">
                            Nombre del proveedor nuevo
                        </label>
                        <input
                            id="proveedorNuevo"
                            className="input"
                            type="text"
                            maxLength={80}
                            autoComplete="off"
                            autoFocus
                            value={nombreNuevo}
                            onChange={(e) => setNombreNuevo(e.target.value)}
                        />
                        {nombreNuevo.trim() && (
                            <span className="campo__ayuda">
                                Se guarda como {normalizarNombreProveedor(nombreNuevo)}
                            </span>
                        )}
                    </div>
                )}

                {nombreNuevo === null && (
                    <div className="campo">
                        <label className="campo__etiqueta" htmlFor="fechaSalida">
                            Fecha de salida
                        </label>
                        <input
                            id="fechaSalida"
                            className="input"
                            type="date"
                            max={hoy}
                            value={fechaSalida}
                            onChange={(e) => setFechaSalida(e.target.value)}
                            required
                        />
                    </div>
                )}

                {pedido && nombreNuevo === null && (
                    <div className="campo">
                        <label className="campo__etiqueta" htmlFor="fechaLlegada">
                            Fecha de llegada
                        </label>
                        <input
                            id="fechaLlegada"
                            className="input"
                            type="date"
                            min={fechaSalida}
                            max={hoy}
                            value={fechaLlegada}
                            onChange={(e) => setFechaLlegada(e.target.value)}
                        />
                        <span className="campo__ayuda">Dejala vacía si todavía no llegó.</span>
                    </div>
                )}

                <div className="modal__acciones">
                    <button
                        type="button"
                        className="btn btn--secundario"
                        onClick={() => (nombreNuevo === null ? onCerrar() : setNombreNuevo(null))}
                        disabled={guardando}
                    >
                        {nombreNuevo === null ? "Cancelar" : "Volver"}
                    </button>
                    <button type="submit" className="btn btn--primario" disabled={guardando}>
                        {guardando ? "Guardando..." : nombreNuevo === null ? "Guardar" : "Agregar"}
                    </button>
                </div>
            </form>
        </Modal>
    );
};

export default ModalPedido;
