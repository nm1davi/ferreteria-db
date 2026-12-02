import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import ChipEstado from "../common/ChipEstado";
import { ESTADO_RETIRO } from "../../constants";
import { formatearDiaMes, timestampADate } from "../../utils/formato";

const ESTADOS_EDITABLES = [ESTADO_RETIRO.A_FACTURAR, ESTADO_RETIRO.FACTURADO];

/** Un retiro dentro del listado de una empresa. */
const RetiroItem = ({ empresaId, retiro, onCambiarEstado }) => {
    const esAFacturar = retiro.estado === ESTADO_RETIRO.A_FACTURAR;
    const fecha = formatearDiaMes(timestampADate(retiro.fechaCreacion));

    return (
        <li className={`retiro-item${esAFacturar ? " retiro-item--a-facturar" : ""}`}>
            <Link className="retiro-item__enlace" to={`/cuentas-corrientes/${empresaId}/${retiro.id}`}>
                <span className="retiro-item__id">{retiro.id}</span>
                <ChipEstado estado={retiro.estado} />
                <span className="retiro-item__fecha">{fecha}</span>
            </Link>

            {/* Contenedor fijo para que las fechas queden alineadas aunque no haya selector */}
            <div className="retiro-item__estado">
                {ESTADOS_EDITABLES.includes(retiro.estado) && (
                    <select
                        className="select"
                        value={retiro.estado}
                        onChange={(e) => onCambiarEstado(retiro, e.target.value)}
                        aria-label={`Cambiar estado de ${retiro.id}`}
                    >
                        <option value={ESTADO_RETIRO.A_FACTURAR}>A facturar</option>
                        <option value={ESTADO_RETIRO.FACTURADO}>Facturado</option>
                    </select>
                )}
            </div>

            <ChevronRight size={18} className="retiro-item__flecha" aria-hidden="true" />
        </li>
    );
};

export default RetiroItem;
