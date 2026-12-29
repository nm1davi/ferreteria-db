import { useEffect, useRef, useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import Loader from "../common/Loader";
import { dibujarPdf } from "../../services/lectorPdfService";

const ANCHO_MAXIMO = 820; // igual que en el CSS

/** Muestra las páginas del mismo archivo que se descarga. `archivo`: null mientras se prepara. */
const VistaPreviaPdf = ({ archivo }) => {
    const [paginas, setPaginas] = useState([]); // [{ url, numero, total }]
    const [fallo, setFallo] = useState(false);
    const [ampliada, setAmpliada] = useState(false);
    const urls = useRef([]);

    useEffect(() => {
        if (!archivo) return;
        let vigente = true;
        const anteriores = urls.current;
        urls.current = [];
        const nitidez = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
        dibujarPdf(
            archivo,
            ANCHO_MAXIMO * nitidez,
            (url, numero, total) => {
                urls.current.push(url);
                setFallo(false);
                // La primera página nueva reemplaza a las anteriores: así no parpadea
                setPaginas((previas) => [...(numero === 1 ? [] : previas), { url, numero, total }]);
                if (numero === 1) anteriores.forEach(URL.revokeObjectURL);
            },
            () => vigente
        ).catch((error) => {
            if (!vigente) return;
            console.error("Error al dibujar la vista previa:", error);
            setFallo(true);
        });
        return () => {
            vigente = false;
        };
    }, [archivo]);
    useEffect(() => () => urls.current.forEach(URL.revokeObjectURL), []);

    if (fallo) {
        return <p className="linea__aviso">No se pudo mostrar la vista previa. Podés descargar el archivo igual.</p>;
    }
    if (!paginas.length) {
        return (
            <div className="loader-pantalla">
                <Loader />
            </div>
        );
    }
    return (
        <section aria-label="Vista previa del PDF" aria-busy={!archivo}>
            <button type="button" className="btn btn--secundario previa__zoom" onClick={() => setAmpliada(!ampliada)}>
                {ampliada ? <ZoomOut size={17} /> : <ZoomIn size={17} />}
                {ampliada ? "Ver la hoja completa" : "Ampliar"}
            </button>
            <div className={`previa${ampliada ? " previa--ampliada" : ""}${archivo ? "" : " previa--vieja"}`}>
                {paginas.map(({ url, numero, total }) => (
                    <figure key={url}>
                        <img src={url} alt={`Página ${numero} de ${total} del pedido`} />
                        <figcaption>
                            Página {numero} de {total}
                        </figcaption>
                    </figure>
                ))}
            </div>
        </section>
    );
};

export default VistaPreviaPdf;
