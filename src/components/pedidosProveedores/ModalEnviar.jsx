import { useState } from "react";
import { Copy, Mail, MessageCircle, Send, Share2 } from "lucide-react";
import ModalPagina from "./ModalPagina";
import { descargarBlob } from "../../utils/archivos";
import { mensajeDeEnvio, pedidoComoTexto } from "../../utils/exportarPedido";
import { formatearFechaIso } from "../../utils/diasHabiles";
import { notificarError, notificarExito } from "../../utils/notificaciones";

const puedeCompartir = (archivo) => Boolean(navigator.canShare?.({ files: [archivo] }));

/**
 * Prepara el envío del pedido: nunca lo manda solo ni lo marca como enviado.
 * @param archivos { PDF: File, Excel: File }
 */
const ModalEnviar = ({ pedido, archivos, onMarcarEnviado, onCerrar }) => {
    const [formato, setFormato] = useState("PDF");
    const [preparado, setPreparado] = useState(false);
    const archivo = archivos[formato];
    const mensaje = mensajeDeEnvio(pedido);

    const compartir = async () => {
        try {
            await navigator.share({ files: [archivo], title: archivo.name, text: mensaje });
            setPreparado(true);
        } catch (error) {
            if (error.name === "AbortError") return; // se cerró sin elegir
            console.error("Error al compartir:", error);
            notificarError("No se pudo compartir. Descargá el archivo y adjuntalo 😕");
        }
    };

    // Un enlace no puede llevar un archivo adjunto: se descarga y se abre el mensaje ya escrito
    const abrir = (enlace) => {
        window.open(enlace, "_blank", "noopener");
        descargarBlob(archivo, archivo.name);
        setPreparado(true);
    };

    const copiar = async () => {
        try {
            await navigator.clipboard.writeText(pedidoComoTexto(pedido));
            notificarExito("Pedido copiado ✅");
            setPreparado(true);
        } catch (error) {
            console.error("Error al copiar:", error);
            notificarError("No se pudo copiar 😕");
        }
    };

    const asunto = `Pedido de DH Ferretería Industrial, ${formatearFechaIso(pedido.fecha)}`;
    const correo = `mailto:?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(mensaje)}`;

    return (
        <ModalPagina icono={<Send size={24} />} titulo={`Enviar a ${pedido.proveedor}`} onCerrar={onCerrar}>
            <div className="faltante-form">
                <div className="segmentado" role="group" aria-label="Archivo">
                    {Object.keys(archivos).map((opcion) => (
                        <button
                            key={opcion}
                            type="button"
                            aria-pressed={formato === opcion}
                            className={`segmentado__opcion${formato === opcion ? " segmentado__opcion--activa" : ""}`}
                            onClick={() => setFormato(opcion)}
                        >
                            {opcion}
                        </button>
                    ))}
                </div>
                {pedido.conPrecios && <p className="linea__aviso">El archivo incluye los precios de lista.</p>}

                {puedeCompartir(archivo) && (
                    <>
                        <button type="button" className="btn btn--primario" onClick={compartir}>
                            <Share2 size={17} />
                            Compartir el archivo
                        </button>
                        <p className="campo__ayuda">Elegís WhatsApp, correo u otra aplicación, con el archivo adjunto.</p>
                    </>
                )}
                <button
                    type="button"
                    className="btn btn--secundario"
                    onClick={() => abrir(`https://wa.me/?text=${encodeURIComponent(mensaje)}`)}
                >
                    <MessageCircle size={17} />
                    Descargar y abrir WhatsApp
                </button>
                <button type="button" className="btn btn--secundario" onClick={() => abrir(correo)}>
                    <Mail size={17} />
                    Descargar y abrir el correo
                </button>
                <p className="campo__ayuda">Estos dos abren el mensaje escrito. Solo falta adjuntar el archivo descargado.</p>
                <button type="button" className="btn btn--secundario" onClick={copiar}>
                    <Copy size={17} />
                    Copiar como texto
                </button>

                {preparado && onMarcarEnviado && (
                    <div className="avisos-lista aviso-accion" role="status">
                        <span>El pedido sigue en preparación. ¿Ya lo mandaste?</span>
                        <button type="button" className="btn btn--secundario" onClick={onMarcarEnviado}>
                            Marcar enviado
                        </button>
                    </div>
                )}
            </div>
        </ModalPagina>
    );
};

export default ModalEnviar;
