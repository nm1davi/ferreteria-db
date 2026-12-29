import { useState } from "react";
import { Truck } from "lucide-react";
import ModalPagina from "./ModalPagina";
import { crearProveedor, normalizarNombreProveedor } from "../../services/pedidosService";
import { claveDeNombre } from "../../utils/nombres";
import { notificarError, notificarExito } from "../../utils/notificaciones";

/** Agrega un proveedor a la lista que comparte con Trazabilidad. */
const ModalProveedor = ({ proveedores, onListo, onCerrar }) => {
    const [nombre, setNombre] = useState("");
    const [guardando, setGuardando] = useState(false);

    const agregar = async (e) => {
        e.preventDefault();
        if (!/[\p{L}\p{N}]/u.test(nombre)) return notificarError("Ingresá el nombre del proveedor");
        // Un proveedor renombrado conserva su ID anterior: hay que buscar por nombre para no duplicarlo
        const existente = proveedores.find((otro) => claveDeNombre(otro.nombre) === claveDeNombre(nombre));
        if (existente) {
            notificarExito(`"${existente.nombre}" ya existía${existente.oculto ? " y está oculto" : ""}`);
            return onListo(existente.id);
        }
        setGuardando(true);
        try {
            const proveedor = await crearProveedor(nombre);
            const actual = proveedores.find(({ id }) => id === proveedor.id)?.nombre;
            notificarExito(
                proveedor.creado
                    ? `Proveedor "${proveedor.nombre}" agregado ✅`
                    : `"${proveedor.nombre}" es el nombre anterior de "${actual}"`
            );
            onListo(proveedor.id);
        } catch (error) {
            console.error("Error al agregar el proveedor:", error);
            notificarError("Error al agregar el proveedor 😕");
            setGuardando(false);
        }
    };

    return (
        <ModalPagina
            icono={<Truck size={24} />}
            titulo="Agregar proveedor"
            onCerrar={() => !guardando && onCerrar()}
        >
            <form className="faltante-form" onSubmit={agregar}>
                <label className="campo">
                    <span className="campo__etiqueta">Nombre del proveedor nuevo</span>
                    <input
                        className="input"
                        maxLength={80}
                        autoComplete="off"
                        autoFocus
                        value={nombre}
                        onChange={(e) => setNombre(e.target.value)}
                    />
                    <span className="campo__ayuda">
                        {nombre.trim()
                            ? `Se guarda como ${normalizarNombreProveedor(nombre)}`
                            : "También va a aparecer en Trazabilidad."}
                    </span>
                </label>
                <div className="faltante-form__acciones">
                    <button type="button" className="btn btn--secundario" onClick={onCerrar} disabled={guardando}>
                        Cancelar
                    </button>
                    <button type="submit" className="btn btn--primario" disabled={guardando}>
                        {guardando ? "Guardando..." : "Agregar"}
                    </button>
                </div>
            </form>
        </ModalPagina>
    );
};

export default ModalProveedor;
