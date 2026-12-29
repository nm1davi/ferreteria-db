import { useEffect, useMemo, useState } from "react";
import { CircleAlert, ClipboardCheck } from "lucide-react";
import EstadoVacio from "../common/EstadoVacio";
import Loader from "../common/Loader";
import AnotarFaltante from "./AnotarFaltante";
import ListaFaltantes from "./ListaFaltantes";
import SelectorProveedor from "./SelectorProveedor";
import { suscribirPendientes } from "../../services/faltantesService";
import { suscribirProveedores } from "../../services/pedidosService";
import { prepararIndice } from "../../utils/buscarProductos";
import { contar } from "../../utils/preciosLista";

const CLAVE_ULTIMO = "faltantes-ultimo-proveedor";

/** `catalogos`: listas en uso, cada una con su `proveedorId`; null mientras se cargan. */
const Faltantes = ({ catalogos }) => {
    const [proveedores, setProveedores] = useState(null); // null = cargando
    const [pendientes, setPendientes] = useState(null); // null = cargando
    const [fallo, setFallo] = useState(false);
    const [proveedorId, setProveedorId] = useState(() => localStorage.getItem(CLAVE_ULTIMO) ?? "");

    useEffect(() => {
        const alFallar = (error) => {
            console.error("Error al cargar los faltantes:", error);
            setFallo(true);
        };
        const cancelar = [suscribirProveedores(setProveedores, alFallar), suscribirPendientes(setPendientes, alFallar)];
        return () => cancelar.forEach((f) => f());
    }, []);

    // Sin conexión, lo anotado se pierde si se cierra la página antes de que se guarde
    const haySinGuardar = (pendientes ?? []).some(({ sinGuardar }) => sinGuardar);
    useEffect(() => {
        if (!haySinGuardar) return;
        const avisar = (e) => e.preventDefault();
        window.addEventListener("beforeunload", avisar);
        return () => window.removeEventListener("beforeunload", avisar);
    }, [haySinGuardar]);

    const indice = useMemo(
        () => prepararIndice((catalogos ?? []).filter((catalogo) => catalogo.proveedorId === proveedorId)),
        [catalogos, proveedorId]
    );

    const porProveedor = useMemo(() => {
        const grupos = new Map();
        (pendientes ?? []).forEach((faltante) => {
            if (!grupos.has(faltante.proveedorId)) grupos.set(faltante.proveedorId, []);
            grupos.get(faltante.proveedorId).push(faltante);
        });
        return grupos;
    }, [pendientes]);

    const elegir = (id) => {
        setProveedorId(id);
        localStorage.setItem(CLAVE_ULTIMO, id);
    };

    if (fallo) {
        return (
            <EstadoVacio
                icono={<CircleAlert size={22} />}
                titulo="No se pudieron cargar los faltantes"
                texto="Revisá la conexión y volvé a entrar."
            />
        );
    }
    if (!proveedores || !pendientes) {
        return (
            <div className="loader-pantalla">
                <Loader />
            </div>
        );
    }

    const proveedor = proveedores.find(({ id }) => id === proveedorId);
    const conPendientes = proveedores.filter(({ id }) => porProveedor.has(id));

    return (
        <>
            <SelectorProveedor
                proveedores={proveedores}
                proveedorId={proveedor?.id ?? ""}
                cantidades={new Map([...porProveedor].map(([id, lista]) => [id, lista.length]))}
                onElegir={elegir}
            />

            {proveedor ? (
                <div className="faltantes-columnas" key={proveedor.id}>
                    <AnotarFaltante
                        proveedor={proveedor}
                        indice={indice}
                        pendientes={porProveedor.get(proveedor.id) ?? []}
                    />
                    <ListaFaltantes proveedor={proveedor} pendientes={porProveedor.get(proveedor.id) ?? []} />
                </div>
            ) : conPendientes.length > 0 ? (
                <div className="proveedores-pendientes">
                    {conPendientes.map(({ id, nombre }) => (
                        <button key={id} type="button" className="panel" onClick={() => elegir(id)}>
                            <strong>{nombre}</strong>
                            <span className="familia__origen">
                                {contar(porProveedor.get(id).length, "faltante pendiente", "faltantes pendientes")}
                            </span>
                        </button>
                    ))}
                </div>
            ) : (
                <EstadoVacio
                    icono={<ClipboardCheck size={22} />}
                    titulo="No hay faltantes pendientes"
                    texto="Elegí un proveedor para anotar el primero."
                />
            )}
        </>
    );
};

export default Faltantes;
