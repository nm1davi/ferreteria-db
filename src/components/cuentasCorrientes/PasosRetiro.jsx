import { Check } from "lucide-react";
import { ESTADO_RETIRO } from "../../constants";

const PASOS = [
    { titulo: "Cabecera", ayuda: "Datos de quien retira" },
    { titulo: "Materiales", ayuda: "Lo que se lleva" },
    { titulo: "Firma del cliente", ayuda: "Con el QR, desde el celular" },
    { titulo: "Facturación", ayuda: "A facturar → facturado" },
];

/** Devuelve qué pasos están completos según el estado del retiro */
const pasosCompletos = ({ cabeceraGuardada, cantidadItems, estado, firmado }) => [
    cabeceraGuardada || firmado,
    cantidadItems > 0 || firmado,
    firmado,
    estado === ESTADO_RETIRO.FACTURADO,
];

/** Barra de progreso del retiro: muestra en qué paso está y qué falta. */
const PasosRetiro = (props) => {
    const completos = pasosCompletos(props);
    const actual = completos.findIndex((completo) => !completo); // -1 = todo terminado

    return (
        <ol className="pasos" aria-label="Progreso del retiro">
            {PASOS.map(({ titulo, ayuda }, i) => {
                const estado = completos[i] ? "completo" : i === actual ? "actual" : "pendiente";
                return (
                    <li key={titulo} className={`paso paso--${estado}`} aria-current={estado === "actual" ? "step" : undefined}>
                        <span className="paso__marca">{completos[i] ? <Check size={15} strokeWidth={3} /> : i + 1}</span>
                        <span className="paso__textos">
                            <span className="paso__titulo">{titulo}</span>
                            <span className="paso__ayuda">{ayuda}</span>
                        </span>
                    </li>
                );
            })}
        </ol>
    );
};

export default PasosRetiro;
