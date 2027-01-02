import { useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { ArchivoNoLegible } from "../../services/lectorTablasService";
import { notificarError } from "../../utils/notificaciones";

/**
 * Botón que elige un archivo y lo lee, mostrando el avance.
 * `alElegir(archivo, avanzar)` lo procesa; si falla con un `ArchivoNoLegible`, se muestra su motivo.
 */
const CargarArchivo = ({ aceptar, primario, etiqueta, children, alElegir, errorGenerico }) => {
    const selector = useRef(null);
    const [avance, setAvance] = useState(null); // texto mientras lee el archivo
    const [motivo, setMotivo] = useState(null);

    const elegir = async (e) => {
        const archivo = e.target.files[0];
        e.target.value = ""; // permite volver a elegir el mismo
        if (!archivo) return;

        setMotivo(null);
        setAvance("Abriendo el archivo...");
        try {
            await alElegir(archivo, setAvance);
        } catch (error) {
            if (error instanceof ArchivoNoLegible) setMotivo(error.message);
            else {
                console.error("Error al leer la lista:", error);
                notificarError(errorGenerico);
            }
        } finally {
            setAvance(null);
        }
    };

    return (
        <>
            <input ref={selector} type="file" accept={aceptar} hidden onChange={elegir} />
            <button
                type="button"
                className={`btn ${primario ? "btn--primario" : "btn--secundario"}`}
                onClick={() => selector.current.click()}
                disabled={avance !== null}
                aria-label={avance ? undefined : etiqueta}
            >
                <FileUp size={18} />
                {avance ?? children}
            </button>
            {motivo && (
                <p className="avisos-lista" role="alert">
                    {motivo}
                </p>
            )}
        </>
    );
};

export default CargarArchivo;
