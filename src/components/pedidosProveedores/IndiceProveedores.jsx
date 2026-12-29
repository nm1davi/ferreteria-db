import { useEffect, useMemo, useState } from "react";
import { Plus, SearchX, Truck } from "lucide-react";
import Buscador from "../common/Buscador";
import CabeceraPagina from "../common/CabeceraPagina";
import EstadoVacio from "../common/EstadoVacio";
import ModalProveedor from "./ModalProveedor";
import { suscribirPendientes } from "../../services/faltantesService";
import { suscribirCantidades } from "../../services/ordenesService";
import { contar } from "../../utils/preciosLista";
import { notificarError } from "../../utils/notificaciones";

const simplificar = (texto) =>
    texto
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();

/** Entrada del módulo: todos los proveedores, de la A a la Z, con sus pedidos y faltantes. */
const IndiceProveedores = ({ proveedores, onAbrir }) => {
    const [busqueda, setBusqueda] = useState("");
    const [cantidades, setCantidades] = useState(null); // null = cargando
    const [pendientes, setPendientes] = useState([]);
    const [agregando, setAgregando] = useState(false);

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

    const buscado = simplificar(busqueda);
    const visibles = proveedores.filter(({ nombre }) => simplificar(nombre).includes(buscado));

    return (
        <>
            <CabeceraPagina
                titulo="Pedidos a proveedores"
                descripcion={contar(proveedores.length, "proveedor", "proveedores")}
            >
                <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Buscar proveedor" />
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
                            <li key={id}>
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
                            </li>
                        );
                    })}
                </ul>
            ) : proveedores.length > 0 ? (
                <EstadoVacio icono={<SearchX size={22} />} titulo="Ningún proveedor coincide con la búsqueda" />
            ) : (
                <EstadoVacio
                    icono={<Truck size={22} />}
                    titulo="Todavía no hay proveedores"
                    texto="Agregá el primero para empezar."
                />
            )}

            {agregando && <ModalProveedor onListo={onAbrir} onCerrar={() => setAgregando(false)} />}
        </>
    );
};

export default IndiceProveedores;
