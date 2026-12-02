import { useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Check, Link2 } from "lucide-react";
import Modal from "../common/Modal";
import { notificarError } from "../../utils/notificaciones";

/**
 * Ventana con el QR para que el cliente firme desde su celular.
 * Se queda "esperando": cuando el cliente firma, el detalle del retiro
 * se actualiza solo (lectura en tiempo real) y esta ventana se cierra.
 */
const ModalFirmaQR = ({ urlFirma, retiroId, quienRetira, onCerrar }) => {
    const [copiado, setCopiado] = useState(false);

    const copiarEnlace = async () => {
        try {
            await navigator.clipboard.writeText(urlFirma);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2000);
        } catch {
            notificarError("No se pudo copiar el enlace");
        }
    };

    return (
        <Modal
            titulo="Firma del cliente"
            onCerrar={onCerrar}
            acciones={
                <>
                    <button className="btn btn--secundario" onClick={copiarEnlace}>
                        {copiado ? <Check size={17} /> : <Link2 size={17} />}
                        {copiado ? "Enlace copiado" : "Copiar enlace"}
                    </button>
                    <button className="btn btn--secundario" onClick={onCerrar}>
                        Cerrar
                    </button>
                </>
            }
        >
            <p className="modal__texto">
                {quienRetira ? (
                    <>
                        <strong>{quienRetira}</strong> escanea el código con la cámara del celular, revisa los materiales
                        y firma.
                    </>
                ) : (
                    "Quien retira escanea el código con la cámara del celular, revisa los materiales y firma."
                )}
            </p>

            <div className="modal__qr">
                <QRCodeCanvas size={232} value={urlFirma} marginSize={1} />
            </div>
            <p className="modal__qr-id">{retiroId}</p>

            <p className="esperando-firma" role="status">
                <span className="esperando-firma__punto" />
                Esperando la firma… esta pantalla se actualiza sola.
            </p>
        </Modal>
    );
};

export default ModalFirmaQR;
