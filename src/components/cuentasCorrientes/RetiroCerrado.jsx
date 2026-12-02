import { useState } from "react";
import { Link } from "react-router-dom";
import { Download, FileCheck2, LoaderCircle } from "lucide-react";
import ChipEstado from "../common/ChipEstado";
import PasosRetiro from "./PasosRetiro";
import { ESTADO_RETIRO } from "../../constants";

/** Vista de un retiro ya firmado: muestra el progreso y permite descargar el PDF. */
const RetiroCerrado = ({ empresaId, retiroId, estado, cantidadItems, onDescargarPdf }) => {
    const [descargando, setDescargando] = useState(false);

    const descargar = async () => {
        setDescargando(true);
        try {
            await onDescargarPdf();
        } finally {
            setDescargando(false);
        }
    };

    const texto =
        estado === ESTADO_RETIRO.FACTURADO
            ? "El cliente firmó este retiro y ya está facturado."
            : "El cliente firmó este retiro. Queda pendiente de facturar: cuando lo factures, cambiá el estado en la lista de retiros.";

    return (
        <div className="pagina">
            <PasosRetiro cabeceraGuardada cantidadItems={cantidadItems} estado={estado} firmado />

            <div className="retiro-cerrado">
                <div className="panel retiro-cerrado__tarjeta">
                    <div className="retiro-cerrado__icono">
                        <FileCheck2 size={30} />
                    </div>
                    <h1 className="retiro-cerrado__titulo">{retiroId} firmado</h1>
                    <div className="retiro-cerrado__estado">
                        <ChipEstado estado={estado} />
                    </div>
                    <p className="retiro-cerrado__texto">{texto}</p>

                    <div className="retiro-cerrado__acciones">
                        <button className="btn btn--primario btn--grande" onClick={descargar} disabled={descargando}>
                            {descargando ? <LoaderCircle size={18} className="girando" /> : <Download size={18} />}
                            {descargando ? "Preparando PDF..." : "Descargar PDF"}
                        </button>
                        <Link className="btn btn--secundario btn--grande" to={`/cuentas-corrientes/${empresaId}`}>
                            Volver a los retiros
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default RetiroCerrado;
