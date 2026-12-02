import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import SignaturePad from "signature_pad";
import { Check, CircleCheck, Eraser, LoaderCircle, PenLine, SearchX } from "lucide-react";
import Loader from "../../components/common/Loader";
import { firmarRetiro, obtenerRetiro } from "../../services/cuentasCorrientesService";
import { calcularTotalConIva, formatearFecha, formatearMoneda, timestampADate } from "../../utils/formato";
import { IVA } from "../../constants";

// Proporción del área de firma (igual que antes: 300x200) para que la firma salga bien en el PDF
const PROPORCION_FIRMA = 3 / 2;

const Marca = () => (
    <div className="firma__marca">
        <img src="/LOGO-EMPRESA.png" alt="" />
        <span>DH Ferretería Industrial</span>
    </div>
);

/** Pantalla final (retiro firmado, ya firmado antes o inexistente) */
const Aviso = ({ icono, tono, titulo, children }) => (
    <div className="firma firma--aviso">
        <Marca />
        <div className="panel firma-aviso">
            <div className={`firma-aviso__icono firma-aviso__icono--${tono}`}>{icono}</div>
            <h1 className="firma-aviso__titulo">{titulo}</h1>
            <div className="firma-aviso__texto">{children}</div>
        </div>
    </div>
);

/** Pantalla pública (se abre desde el QR en el celular) para firmar un retiro. */
export default function PantallaFirma() {
    const { empresaId, retiroId } = useParams();

    const [retiro, setRetiro] = useState(null);
    const [noEncontrado, setNoEncontrado] = useState(false);
    const [hayTrazo, setHayTrazo] = useState(false);
    const [guardando, setGuardando] = useState(false);
    const [firmado, setFirmado] = useState(false);
    const canvasRef = useRef(null);
    const padRef = useRef(null);

    useEffect(() => {
        obtenerRetiro(empresaId, retiroId)
            .then((data) => (data ? setRetiro(data) : setNoEncontrado(true)))
            .catch((error) => {
                console.error("Error al cargar el retiro:", error);
                setNoEncontrado(true);
            });
    }, [empresaId, retiroId]);

    // Inicializa el pad ocupando todo el ancho, con buena definición en pantallas de alta densidad
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!retiro || retiro.firma || !canvas) return;

        const escala = Math.min(window.devicePixelRatio || 1, 2);
        const ancho = canvas.offsetWidth;
        canvas.width = ancho * escala;
        canvas.height = (ancho / PROPORCION_FIRMA) * escala;
        canvas.getContext("2d").scale(escala, escala);

        const pad = new SignaturePad(canvas, {
            backgroundColor: "rgba(255,255,255,1)",
            penColor: "#0b1a33",
            minWidth: 0.8,
            maxWidth: 2.6,
        });
        pad.addEventListener("endStroke", () => setHayTrazo(true));
        padRef.current = pad;

        return () => pad.off();
    }, [retiro]);

    const borrarFirma = () => {
        padRef.current?.clear();
        setHayTrazo(false);
    };

    const confirmarFirma = async () => {
        if (!padRef.current || padRef.current.isEmpty()) {
            alert("Debe firmar antes de confirmar.");
            return;
        }

        setGuardando(true);
        try {
            await firmarRetiro(empresaId, retiroId, padRef.current.toDataURL("image/png"));
            setFirmado(true);
        } catch (error) {
            console.error("Error al guardar la firma:", error);
            alert("No se pudo guardar la firma. Intente nuevamente.");
            setGuardando(false);
        }
    };

    // ---------- Estados finales ----------
    if (noEncontrado) {
        return (
            <Aviso icono={<SearchX size={30} />} tono="neutro" titulo="No encontramos este retiro">
                <p>Revisá que el código QR sea el correcto o pedí uno nuevo en el mostrador.</p>
            </Aviso>
        );
    }

    if (!retiro) {
        return (
            <div className="firma__cargando">
                <Loader />
            </div>
        );
    }

    if (firmado) {
        return (
            <Aviso icono={<CircleCheck size={32} />} tono="exito" titulo="¡Listo, retiro firmado!">
                <p>
                    {retiro.quienRetira ? `Gracias, ${retiro.quienRetira}. ` : "Gracias. "}
                    El retiro <strong>{retiroId}</strong> quedó registrado con tu firma.
                </p>
                <p>Ya podés cerrar esta página.</p>
            </Aviso>
        );
    }

    if (retiro.firma) {
        return (
            <Aviso icono={<CircleCheck size={32} />} tono="exito" titulo="Este retiro ya está firmado">
                <p>
                    El retiro <strong>{retiroId}</strong> ya tiene una firma registrada. No hace falta volver a firmarlo.
                </p>
            </Aviso>
        );
    }

    // ---------- Firma ----------
    const fecha = timestampADate(retiro.fechaCreacion);
    const subtotal = Number(retiro.totalGeneral ?? 0);
    const items = retiro.items ?? [];

    const datos = [
        ["Señor/es", retiro.senores],
        ["Quien retira", retiro.quienRetira],
        ["Destino", retiro.destinoDeMaterial],
        ["Orden de compra", retiro.ordenDeCompra],
        ["Fecha", fecha ? formatearFecha(fecha) : null],
    ];

    return (
        <div className="firma">
            <Marca />

            <header className="firma__cabecera">
                <p className="firma__numero">{retiroId}</p>
                <h1 className="firma__titulo">Retiro de materiales</h1>
                <p className="firma__intro">Revisá lo que retirás y firmá al final para confirmar.</p>
            </header>

            <section className="panel">
                <dl className="firma__datos">
                    {datos.map(([etiqueta, valor]) => (
                        <div className="firma__dato" key={etiqueta}>
                            <dt>{etiqueta}</dt>
                            <dd>{valor || "–"}</dd>
                        </div>
                    ))}
                </dl>
            </section>

            <section className="panel">
                <div className="panel__cabecera">
                    <h2 className="panel__titulo">Qué retirás</h2>
                    <span className="chip chip--neutro">
                        {items.length} {items.length === 1 ? "ítem" : "ítems"}
                    </span>
                </div>
                <ul className="firma__items">
                    {items.map((item) => (
                        <li className="firma__item" key={item.id}>
                            <span className="firma__item-cantidad">{item.cantidad}</span>
                            <span className="firma__item-descripcion">{item.descripcion}</span>
                            <span className="firma__item-total">$ {formatearMoneda(item.precioTotal)}</span>
                        </li>
                    ))}
                </ul>
                <div className="firma__totales">
                    <div className="resumen__fila">
                        <span>Subtotal</span>
                        <span>$ {formatearMoneda(subtotal)}</span>
                    </div>
                    <div className="resumen__fila">
                        <span>IVA {Math.round(IVA * 100)} %</span>
                        <span>$ {formatearMoneda(subtotal * IVA)}</span>
                    </div>
                    <div className="resumen__total">
                        <span>Total</span>
                        <span className="resumen__total-valor">$ {formatearMoneda(calcularTotalConIva(subtotal))}</span>
                    </div>
                </div>
            </section>

            <section className="panel firma__panel-firma">
                <div className="panel__cabecera">
                    <h2 className="panel__titulo">Tu firma</h2>
                    <span className="campo__ayuda">Firmá con el dedo dentro del recuadro</span>
                </div>
                <div className="firma__panel-canvas">
                    <div className={`firma__lienzo${hayTrazo ? " firma__lienzo--con-trazo" : ""}`}>
                        <canvas ref={canvasRef} className="firma-digital" aria-label="Área para firmar" />
                        <div className="firma__guia" aria-hidden="true">
                            <PenLine size={16} />
                            <span>Firme aquí</span>
                        </div>
                    </div>
                </div>
            </section>

            <div className="firma__acciones">
                <button className="btn btn--secundario btn--grande" onClick={borrarFirma} disabled={guardando}>
                    <Eraser size={18} />
                    Borrar
                </button>
                <button
                    className="btn btn--primario btn--grande"
                    onClick={confirmarFirma}
                    disabled={guardando || !hayTrazo}
                >
                    {guardando ? <LoaderCircle size={18} className="girando" /> : <Check size={18} />}
                    {guardando ? "Guardando..." : "Confirmar firma"}
                </button>
            </div>
        </div>
    );
}
