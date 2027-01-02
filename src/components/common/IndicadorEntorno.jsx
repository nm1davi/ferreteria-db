import { useEffect } from "react";
import { ENTORNO, entorno } from "../../config/entorno";
import "../../styles/entorno.css";

const ETIQUETAS = {
    [ENTORNO.DESARROLLO]: "DESARROLLO",
    [ENTORNO.PRUEBAS]: "PRUEBAS",
};

/** Franja fija que distingue las versiones de prueba. En producción no muestra nada. */
const IndicadorEntorno = () => {
    const etiqueta = ETIQUETAS[entorno.nombre];

    useEffect(() => {
        if (!etiqueta) return;
        document.title = `[${etiqueta}] ${document.title}`;
        document.documentElement.classList.add("con-indicador-entorno");
    }, [etiqueta]);

    if (!etiqueta) return null;

    return (
        <div className="indicador-entorno" role="status">
            <strong>{etiqueta}</strong> · Datos ficticios, sin conexión con la base real
        </div>
    );
};

export default IndicadorEntorno;
