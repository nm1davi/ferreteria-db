import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ClipboardList, Plus } from "lucide-react";
import CabeceraPagina from "../../components/common/CabeceraPagina";
import EstadoVacio from "../../components/common/EstadoVacio";
import Loader from "../../components/common/Loader";
import RetiroItem from "../../components/cuentasCorrientes/RetiroItem";
import { cambiarEstadoRetiro, crearRetiro, obtenerRetiros } from "../../services/cuentasCorrientesService";
import { nombreEmpresaDesdeId } from "../../utils/formato";
import { ESTADO_RETIRO } from "../../constants";

const RetirosCliente = () => {
    const { empresaId } = useParams();
    const navigate = useNavigate();
    const [retiros, setRetiros] = useState(null); // null = cargando
    const [creando, setCreando] = useState(false);

    const nombreEmpresa = nombreEmpresaDesdeId(empresaId);

    useEffect(() => {
        obtenerRetiros(empresaId)
            .then(setRetiros)
            .catch((error) => {
                console.error("Error al cargar retiros:", error);
                setRetiros([]);
            });
    }, [empresaId]);

    const agregarRetiro = async () => {
        setCreando(true);
        try {
            const idRetiro = await crearRetiro(empresaId);
            navigate(`/cuentas-corrientes/${empresaId}/${idRetiro}`);
        } catch (error) {
            console.error("Error al crear retiro:", error);
            setCreando(false);
        }
    };

    const actualizarEstado = async (retiro, nuevoEstado) => {
        try {
            const cambio = await cambiarEstadoRetiro(empresaId, retiro, nuevoEstado);
            if (!cambio) return;

            setRetiros((prev) => prev.map((r) => (r.id === retiro.id ? { ...r, estado: nuevoEstado } : r)));
        } catch (error) {
            console.error("Error al cambiar estado del retiro:", error);
        }
    };

    const aFacturar = retiros?.filter((r) => r.estado === ESTADO_RETIRO.A_FACTURAR).length ?? 0;
    const descripcion = !retiros
        ? "Cargando..."
        : `${retiros.length} ${retiros.length === 1 ? "retiro" : "retiros"}` +
          (aFacturar > 0 ? `, ${aFacturar} a facturar` : "");

    const botonNuevo = (
        <button onClick={agregarRetiro} className="btn btn--primario" disabled={creando}>
            <Plus size={18} />
            {creando ? "Creando..." : "Nuevo retiro"}
        </button>
    );

    return (
        <div className="pagina">
            <CabeceraPagina
                titulo={nombreEmpresa}
                descripcion={descripcion}
                volverA="/cuentas-corrientes"
                volverTexto="Cuentas corrientes"
            >
                {botonNuevo}
            </CabeceraPagina>

            <section className="panel">
                {!retiros ? (
                    <div className="loader-pantalla">
                        <Loader />
                    </div>
                ) : retiros.length === 0 ? (
                    <EstadoVacio
                        icono={<ClipboardList size={22} />}
                        titulo="No hay retiros de materiales cargados"
                        texto="Creá el primer retiro para esta empresa."
                    />
                ) : (
                    <ul className="lista-retiros">
                        {retiros.map((retiro) => (
                            <RetiroItem
                                key={retiro.id}
                                empresaId={empresaId}
                                retiro={retiro}
                                onCambiarEstado={actualizarEstado}
                            />
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
};

export default RetirosCliente;
