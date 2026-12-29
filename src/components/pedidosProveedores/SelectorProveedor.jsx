import { useState } from "react";
import { Plus } from "lucide-react";
import { crearProveedor, normalizarNombreProveedor } from "../../services/pedidosService";
import { notificarError, notificarExito } from "../../utils/notificaciones";

/** Elige entre los proveedores de Trazabilidad. Los nuevos se agregan a esa misma lista. */
const SelectorProveedor = ({ proveedores, proveedorId, cantidades, onElegir }) => {
    const [nombreNuevo, setNombreNuevo] = useState(null); // null = no se está agregando
    const [guardando, setGuardando] = useState(false);

    const agregar = async (e) => {
        e.preventDefault();
        if (!/[\p{L}\p{N}]/u.test(nombreNuevo)) return notificarError("Ingresá el nombre del proveedor");
        setGuardando(true);
        try {
            const { id, nombre, creado } = await crearProveedor(nombreNuevo);
            onElegir(id);
            setNombreNuevo(null);
            notificarExito(creado ? `Proveedor "${nombre}" agregado ✅` : `"${nombre}" ya existía: quedó seleccionado`);
        } catch (error) {
            console.error("Error al agregar el proveedor:", error);
            notificarError("Error al agregar el proveedor 😕");
        } finally {
            setGuardando(false);
        }
    };

    if (nombreNuevo !== null) {
        return (
            <form className="selector-proveedor" onSubmit={agregar}>
                <label className="campo">
                    <span className="campo__etiqueta">Nombre del proveedor nuevo</span>
                    <input
                        className="input"
                        maxLength={80}
                        autoComplete="off"
                        autoFocus
                        value={nombreNuevo}
                        onChange={(e) => setNombreNuevo(e.target.value)}
                    />
                    {nombreNuevo.trim() && (
                        <span className="campo__ayuda">Se guarda como {normalizarNombreProveedor(nombreNuevo)}</span>
                    )}
                </label>
                <div className="selector-proveedor__acciones">
                    <button
                        type="button"
                        className="btn btn--secundario"
                        onClick={() => setNombreNuevo(null)}
                        disabled={guardando}
                    >
                        Volver
                    </button>
                    <button type="submit" className="btn btn--primario" disabled={guardando}>
                        {guardando ? "Guardando..." : "Agregar"}
                    </button>
                </div>
            </form>
        );
    }

    return (
        <div className="selector-proveedor">
            <div className="campo">
                <label className="campo__etiqueta" htmlFor="proveedorFaltantes">
                    Proveedor
                </label>
                <select
                    id="proveedorFaltantes"
                    className="select selector-proveedor__select"
                    value={proveedorId}
                    onChange={(e) => onElegir(e.target.value)}
                >
                    <option value="">Elegir proveedor</option>
                    {proveedores.map(({ id, nombre }) => (
                        <option key={id} value={id}>
                            {nombre}
                            {cantidades.has(id) ? ` (${cantidades.get(id)})` : ""}
                        </option>
                    ))}
                </select>
            </div>
            <button type="button" className="btn btn--secundario" onClick={() => setNombreNuevo("")}>
                <Plus size={17} />
                Agregar proveedor
            </button>
        </div>
    );
};

export default SelectorProveedor;
