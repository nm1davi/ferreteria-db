import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SearchX, Trash2, UserPlus, Users } from "lucide-react";
import CabeceraPagina from "../../components/common/CabeceraPagina";
import Buscador from "../../components/common/Buscador";
import EstadoVacio from "../../components/common/EstadoVacio";
import Modal from "../../components/common/Modal";
import FilaCliente from "../../components/clientes/FilaCliente";
import { eliminarCliente, obtenerClientes } from "../../services/clientesService";
import { notificarError, notificarExito } from "../../utils/notificaciones";
import { CAMPO_CLIENTE, DURACION_MENSAJE_COPIADO_MS } from "../../constants";

const NOMBRE_CAMPO = { cuit: "CUIT", mail: "mail" };

const VisualizarClientes = () => {
    const navigate = useNavigate();
    const [clientes, setClientes] = useState(null); // null = cargando
    const [busqueda, setBusqueda] = useState("");
    const [aEliminar, setAEliminar] = useState(null); // { id, razonSocial } | null
    const [eliminando, setEliminando] = useState(false);
    // Qué dato se acaba de copiar: { id, campo } | null
    const [copiado, setCopiado] = useState(null);
    const timeoutCopiadoRef = useRef(null);

    useEffect(() => {
        obtenerClientes()
            .then(setClientes)
            .catch((error) => {
                console.error("Error al obtener los clientes:", error);
                notificarError("Error al cargar los clientes 😕");
                setClientes([]);
            });

        return () => clearTimeout(timeoutCopiadoRef.current);
    }, []);

    const clientesFiltrados = useMemo(() => {
        const texto = busqueda.toLowerCase();
        return (clientes ?? []).filter((cliente) => {
            const razonSocial = cliente[CAMPO_CLIENTE.RAZON_SOCIAL]?.toLowerCase() || "";
            const cuit = String(cliente[CAMPO_CLIENTE.CUIT] || "");
            return razonSocial.includes(texto) || cuit.includes(texto);
        });
    }, [clientes, busqueda]);

    const copiar = useCallback(async (id, campo, valor) => {
        if (!valor || valor === "-") return;

        try {
            await navigator.clipboard.writeText(String(valor));
            setCopiado({ id, campo });
            clearTimeout(timeoutCopiadoRef.current);
            timeoutCopiadoRef.current = setTimeout(() => setCopiado(null), DURACION_MENSAJE_COPIADO_MS);
        } catch {
            notificarError(`No se pudo copiar el ${NOMBRE_CAMPO[campo]} 😕`);
        }
    }, []);

    const editar = useCallback((id) => navigate(`/editar-clientes?id=${id}`), [navigate]);

    const pedirConfirmacion = useCallback((id, razonSocial) => setAEliminar({ id, razonSocial }), []);

    const confirmarEliminacion = async () => {
        const { id, razonSocial } = aEliminar;
        setEliminando(true);

        try {
            await eliminarCliente(id);
            setClientes((prev) => prev.filter((c) => c.id !== id));
            notificarExito(`Cliente "${razonSocial}" eliminado ✅`);
        } catch (error) {
            console.error("Error al eliminar cliente:", error);
            notificarError("Error al eliminar el cliente 😕");
        } finally {
            setEliminando(false);
            setAEliminar(null);
        }
    };

    const total = clientes?.length ?? 0;

    return (
        <div className="pagina">
            <CabeceraPagina
                titulo="Clientes"
                descripcion={clientes ? `${total} ${total === 1 ? "cliente registrado" : "clientes registrados"}` : "Cargando..."}
            >
                <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Buscar por razón social o CUIT" />
                <Link className="btn btn--primario" to="/registrar-clientes">
                    <UserPlus size={18} />
                    Nuevo cliente
                </Link>
            </CabeceraPagina>

            <section className="panel">
                {clientes && clientesFiltrados.length === 0 ? (
                    busqueda ? (
                        <EstadoVacio
                            icono={<SearchX size={22} />}
                            titulo="No se encontraron resultados"
                            texto={`Ningún cliente coincide con "${busqueda}".`}
                        />
                    ) : (
                        <EstadoVacio
                            icono={<Users size={22} />}
                            titulo="Todavía no hay clientes"
                            texto="Registrá el primero para empezar."
                        />
                    )
                ) : (
                    <div className="tabla-contenedor">
                        <table className="tabla">
                            <thead>
                                <tr>
                                    <th>Razón social</th>
                                    <th>CUIT</th>
                                    <th>Teléfono</th>
                                    <th className="tabla-ocultable">Mail</th>
                                    <th className="alinear-derecha">Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {clientesFiltrados.map((cliente) => (
                                    <FilaCliente
                                        key={cliente.id}
                                        cliente={cliente}
                                        campoCopiado={copiado?.id === cliente.id ? copiado.campo : null}
                                        onCopiar={copiar}
                                        onEditar={editar}
                                        onEliminar={pedirConfirmacion}
                                    />
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {aEliminar && (
                <Modal
                    icono={<Trash2 size={24} />}
                    tono="peligro"
                    titulo="¿Eliminar cliente?"
                    onCerrar={() => !eliminando && setAEliminar(null)}
                    acciones={
                        <>
                            <button className="btn btn--secundario" onClick={() => setAEliminar(null)} disabled={eliminando}>
                                Cancelar
                            </button>
                            <button className="btn btn--peligro" onClick={confirmarEliminacion} disabled={eliminando}>
                                {eliminando ? "Eliminando..." : "Eliminar"}
                            </button>
                        </>
                    }
                >
                    <p className="modal__texto">
                        Se va a eliminar <strong>{aEliminar.razonSocial}</strong>. Esta acción no se puede deshacer.
                    </p>
                </Modal>
            )}
        </div>
    );
};

export default VisualizarClientes;
