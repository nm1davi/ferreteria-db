import { useEffect, useMemo, useState } from "react";
import { Eye, EyeOff, Pencil, Plus, SearchX, Truck } from "lucide-react";
import Buscador from "../common/Buscador";
import CabeceraPagina from "../common/CabeceraPagina";
import EstadoVacio from "../common/EstadoVacio";
import ModalAdministrarProveedor from "./ModalAdministrarProveedor";
import ModalProveedor from "./ModalProveedor";
import { suscribirPendientes } from "../../services/faltantesService";
import { suscribirCantidades } from "../../services/ordenesService";
import { claveDeNombre } from "../../utils/nombres";
import { contar } from "../../utils/preciosLista";
import { notificarError } from "../../utils/notificaciones";

/** Entrada del módulo: todos los proveedores, de la A a la Z, con sus pedidos y faltantes. */
const IndiceProveedores = ({ proveedores, onAbrir }) => {
    const [busqueda, setBusqueda] = useState("");
    const [cantidades, setCantidades] = useState(null); // null = cargando
    const [pendientes, setPendientes] = useState([]);
    const [agregando, setAgregando] = useState(false);
    const [editando, setEditando] = useState(null); // ID del proveedor
    const [verOcultos, setVerOcultos] = useState(false);

    useEffect(() => {
        const alFallar = (error) => {
            console.error("Error al cargar las cantidades:", error);
            notificarError("Error al cargar las cantidades 😕");
        };
        const cancelar = [suscribirCantidades(setCantidades, alFallar), suscribirPendientes(setPendientes, alFallar)];
        return () => cancelar.forEach((f) => f());
    }, []);

    const faltantes = useMemo(() => {
        const mapa = new Map();
        pendientes.forEach(({ proveedorId }) => mapa.set(proveedorId, (mapa.get(proveedorId) ?? 0) + 1));
        return mapa;
    }, [pendientes]);

    const conPendientes = (id) => Boolean(cantidades?.enPreparacion[id]) || faltantes.has(id);
    // Lo pendiente nunca queda escondido, aunque el proveedor esté oculto
    const estaOculto = ({ id, oculto }) => Boolean(oculto) && !conPendientes(id);
    const ocultos = proveedores.filter(estaOculto).length;
    const mostrandoOcultos = verOcultos && ocultos > 0;
    const buscado = claveDeNombre(busqueda);
    const visibles = proveedores.filter(
        (proveedor) => estaOculto(proveedor) === mostrandoOcultos && claveDeNombre(proveedor.nombre).includes(buscado)
    );
    const enEdicion = proveedores.find(({ id }) => id === editando);

    return (
        <>
            <CabeceraPagina
                titulo="Pedidos a proveedores"
                descripcion={contar(proveedores.length - ocultos, "proveedor", "proveedores")}
            >
                <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Buscar proveedor" />
                {ocultos > 0 && (
                    <button type="button" className="btn btn--secundario" onClick={() => setVerOcultos(!mostrandoOcultos)}>
                        {mostrandoOcultos ? <Eye size={18} /> : <EyeOff size={18} />}
                        {mostrandoOcultos ? "Ver activos" : `Ver ocultos (${ocultos})`}
                    </button>
                )}
                <button type="button" className="btn btn--secundario" onClick={() => setAgregando(true)}>
                    <Plus size={18} />
                    Agregar proveedor
                </button>
            </CabeceraPagina>

            {visibles.length > 0 ? (
                <ul className="proveedores">
                    {visibles.map(({ id, nombre }) => {
                        const enPreparacion = cantidades?.enPreparacion[id] ?? 0;
                        return (
                            <li key={id} className="proveedores__item">
                                <button type="button" className="panel proveedor" onClick={() => onAbrir(id)}>
                                    <strong>{nombre}</strong>
                                    <span className="proveedor__cantidad">
                                        {cantidades ? contar(cantidades.totales[id] ?? 0, "pedido", "pedidos") : "..."}
                                    </span>
                                    <span className="proveedor__avisos">
                                        {enPreparacion > 0 && (
                                            <span className="chip chip--abierto">{enPreparacion} en preparación</span>
                                        )}
                                        {faltantes.has(id) && (
                                            <span className="chip chip--a-facturar">
                                                {contar(faltantes.get(id), "faltante", "faltantes")}
                                            </span>
                                        )}
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    className="btn-icono proveedor__editar"
                                    onClick={() => setEditando(id)}
                                    title="Editar proveedor"
                                    aria-label={`Editar ${nombre}`}
                                >
                                    <Pencil size={16} />
                                </button>
                            </li>
                        );
                    })}
                </ul>
            ) : proveedores.length > 0 ? (
                <EstadoVacio
                    icono={<SearchX size={22} />}
                    titulo={buscado ? "Ningún proveedor coincide con la búsqueda" : "Todos los proveedores están ocultos"}
                />
            ) : (
                <EstadoVacio
                    icono={<Truck size={22} />}
                    titulo="Todavía no hay proveedores"
                    texto="Agregá el primero para empezar."
                />
            )}

            {agregando && (
                <ModalProveedor proveedores={proveedores} onListo={onAbrir} onCerrar={() => setAgregando(false)} />
            )}
            {enEdicion && (
                <ModalAdministrarProveedor
                    proveedor={enEdicion}
                    proveedores={proveedores}
                    conPendientes={!cantidades || conPendientes(enEdicion.id)}
                    onCerrar={() => setEditando(null)}
                />
            )}
        </>
    );
};

export default IndiceProveedores;
