import { useRef, useState } from "react";
import { FileDown, LoaderCircle } from "lucide-react";
import CabeceraPagina from "../components/common/CabeceraPagina";
import SelectorPdf from "../components/facturas/SelectorPdf";
import { claveArchivo, descargarBlob, esArchivoPdf, limpiarInputArchivo } from "../utils/archivos";

const describirSeleccion = (factura, cantidadRetiros) => {
    if (!factura) return "Elegí la factura para poder generar el PDF.";
    if (cantidadRetiros === 0) return "1 factura, sin retiros adjuntos.";
    return `1 factura y ${cantidadRetiros} ${cantidadRetiros === 1 ? "retiro" : "retiros"} en un solo PDF.`;
};

const GenerarFacturas = () => {
    const [factura, setFactura] = useState(null); // File | null
    const [retiros, setRetiros] = useState([]); // File[]
    const [generando, setGenerando] = useState(false);

    const facturaInputRef = useRef(null);
    const retirosInputRef = useRef(null);

    const onSeleccionarFactura = (e) => {
        const archivo = e.target.files?.[0];
        if (!archivo) return;

        if (!esArchivoPdf(archivo)) {
            alert("La factura debe ser un PDF.");
        } else {
            setFactura(archivo);
        }

        // Permite volver a seleccionar el mismo archivo
        limpiarInputArchivo(facturaInputRef);
    };

    const onSeleccionarRetiros = (e) => {
        const archivos = Array.from(e.target.files || []);
        if (archivos.length === 0) return;

        const pdfs = archivos.filter(esArchivoPdf);
        if (pdfs.length !== archivos.length) {
            alert("Algunos archivos no eran PDF y fueron ignorados.");
        }

        // Evita duplicados por nombre + tamaño
        setRetiros((prev) => {
            const porClave = new Map(prev.map((f) => [claveArchivo(f), f]));
            pdfs.forEach((f) => porClave.set(claveArchivo(f), f));
            return Array.from(porClave.values());
        });

        limpiarInputArchivo(retirosInputRef);
    };

    const eliminarRetiro = (clave) => {
        setRetiros((prev) => prev.filter((f) => claveArchivo(f) !== clave));
    };

    const onProcesar = async () => {
        if (!factura) {
            alert("Seleccioná una factura PDF.");
            return;
        }

        setGenerando(true);
        try {
            // pdf-lib y pdf.js se descargan recién cuando se necesitan
            const { generarFacturaFinal } = await import("../services/facturasPdfService");
            const pdf = await generarFacturaFinal({ facturaFile: factura, retiroFiles: retiros });

            descargarBlob(pdf, `FACTURA_FINAL_${Date.now()}.pdf`);

            setFactura(null);
            setRetiros([]);
            limpiarInputArchivo(facturaInputRef);
            limpiarInputArchivo(retirosInputRef);
        } catch (err) {
            alert(err?.message || "Error generando PDF");
        } finally {
            setGenerando(false);
        }
    };

    return (
        <div className="pagina">
            <CabeceraPagina
                titulo="Facturas PDF"
                descripcion="Uní la factura de ARCA con los retiros firmados en un solo archivo, con el logo de la empresa."
            />

            <div className="facturas-grilla">
                <SelectorPdf
                    id="factura"
                    titulo="Factura"
                    descripcion="Se usa la primera página del PDF de ARCA."
                    textoZona="Elegir factura en PDF"
                    inputRef={facturaInputRef}
                    archivos={factura ? [factura] : []}
                    mensajeVacio="No hay factura seleccionada."
                    onSeleccionar={onSeleccionarFactura}
                    onEliminar={() => setFactura(null)}
                    etiquetaEliminar="Eliminar factura"
                />

                <SelectorPdf
                    id="retiros"
                    titulo="Retiros"
                    descripcion="Se agregan al final, en el orden en que los elijas."
                    textoZona="Elegir uno o varios retiros"
                    inputRef={retirosInputRef}
                    multiple
                    archivos={retiros}
                    mensajeVacio="No hay retiros seleccionados."
                    onSeleccionar={onSeleccionarRetiros}
                    onEliminar={eliminarRetiro}
                />
            </div>

            <div className="panel barra-accion">
                <p className="barra-accion__texto">{describirSeleccion(factura, retiros.length)}</p>
                <button className="btn btn--primario btn--grande" onClick={onProcesar} disabled={generando}>
                    {generando ? <LoaderCircle size={18} className="girando" /> : <FileDown size={18} />}
                    {generando ? "Generando..." : "Generar PDF"}
                </button>
            </div>
        </div>
    );
};

export default GenerarFacturas;
