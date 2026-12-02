import { useState } from "react";
import { Send } from "lucide-react";
import CabeceraPagina from "../components/common/CabeceraPagina";
import { notificarError } from "../utils/notificaciones";
import { WHATSAPP_PREFIJO_MENSAJE, WHATSAPP_TEXTO_MENSAJE } from "../constants";

const DIGITOS_TELEFONO = 10;

// Cómo se ve el mensaje en WhatsApp (los * ponen el texto en negrita)
const TEXTO_VISIBLE = WHATSAPP_TEXTO_MENSAJE.replace(/\*/g, "");

const horaActual = () => new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });

const EnvioDeMensaje = () => {
    const [numero, setNumero] = useState("");
    const soloDigitos = numero.replace(/[^0-9]/g, "");

    const handleEnviar = (e) => {
        e.preventDefault();

        if (soloDigitos.length !== DIGITOS_TELEFONO) {
            notificarError(`❌ Número inválido. Debe tener ${DIGITOS_TELEFONO} dígitos.`);
            return;
        }

        const texto = encodeURIComponent(WHATSAPP_TEXTO_MENSAJE);
        window.open(`https://wa.me/${WHATSAPP_PREFIJO_MENSAJE}${soloDigitos}?text=${texto}`, "_blank");
    };

    return (
        <div className="pagina">
            <CabeceraPagina
                titulo="WhatsApp"
                descripcion="Abrí un chat con cualquier número, aunque no esté cargado como cliente."
            />

            <div className="whatsapp-grilla">
                <form className="panel" onSubmit={handleEnviar}>
                    <div className="panel__cuerpo">
                        <div className="campo">
                            <label className="campo__etiqueta" htmlFor="telefono-whatsapp">
                                Número de celular
                            </label>
                            <div className="telefono">
                                <span className="telefono__prefijo">+54 9</span>
                                <input
                                    id="telefono-whatsapp"
                                    className="input"
                                    type="tel"
                                    inputMode="numeric"
                                    autoComplete="off"
                                    placeholder="2615551234"
                                    value={numero}
                                    onChange={(e) => setNumero(e.target.value)}
                                />
                            </div>
                            <p className="campo__ayuda">
                                10 dígitos: código de área sin 0 y número sin 15 ({soloDigitos.length}/{DIGITOS_TELEFONO})
                            </p>
                        </div>
                    </div>
                    <div className="panel__pie">
                        <button className="btn btn--primario" type="submit">
                            <Send size={17} />
                            Abrir chat
                        </button>
                    </div>
                </form>

                <section className="panel vista-previa" aria-label="Vista previa del mensaje">
                    <h2 className="panel__titulo">Mensaje que se envía</h2>
                    <div className="vista-previa__chat">
                        <p className="burbuja">
                            {TEXTO_VISIBLE}
                            <span className="burbuja__hora">{horaActual()}</span>
                        </p>
                    </div>
                </section>
            </div>
        </div>
    );
};

export default EnvioDeMensaje;
