import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { Info, PenLine, Plus, QrCode, Save } from "lucide-react";
import CabeceraPagina from "../../components/common/CabeceraPagina";
import ChipEstado from "../../components/common/ChipEstado";
import Modal from "../../components/common/Modal";
import RetiroCerrado from "../../components/cuentasCorrientes/RetiroCerrado";
import PasosRetiro from "../../components/cuentasCorrientes/PasosRetiro";
import ModalFirmaQR from "../../components/cuentasCorrientes/ModalFirmaQR";
import TablaItemsRetiro from "../../components/cuentasCorrientes/TablaItemsRetiro";
import { actualizarRetiro, suscribirRetiro } from "../../services/cuentasCorrientesService";
import {
    calcularTotalConIva,
    calcularTotalItems,
    formatearFecha,
    formatearMoneda,
    nombreEmpresaDesdeId,
    timestampADate,
} from "../../utils/formato";
import { ESTADO_RETIRO, INDICES_PRECIO, IVA, URL_APP_PRODUCCION } from "../../constants";

const CAMPOS_CABECERA = [
    { campo: "senores", etiqueta: "Señor/es", ancho: true },
    { campo: "quienRetira", etiqueta: "Quien retira" },
    { campo: "fecha", etiqueta: "Fecha", soloLectura: true },
    { campo: "destinoDeMaterial", etiqueta: "Destino de materiales" },
    { campo: "ordenDeCompra", etiqueta: "Orden de compra" },
];

const ITEM_VACIO = { cantidad: "", descripcion: "", precioLista: "" };

const cabeceraInicial = (nombreEmpresa) => ({
    senores: nombreEmpresa,
    quienRetira: "",
    destinoDeMaterial: "",
    ordenDeCompra: "",
});

export default function RetiroDetalle() {
    const { empresaId, retiroId } = useParams();
    const nombreEmpresa = useMemo(() => nombreEmpresaDesdeId(empresaId), [empresaId]);

    const [cabecera, setCabecera] = useState(() => cabeceraInicial(nombreEmpresa));
    const [cabeceraGuardada, setCabeceraGuardada] = useState(false);
    const [indice, setIndice] = useState(0);
    const [fechaCreacion, setFechaCreacion] = useState(null);

    const [items, setItems] = useState([]);
    const [nuevoItem, setNuevoItem] = useState(ITEM_VACIO);

    const [estado, setEstado] = useState(ESTADO_RETIRO.ABIERTO);
    const [firma, setFirma] = useState(null);

    const [mostrarConfirmarFirma, setMostrarConfirmarFirma] = useState(false);
    const [mostrarQR, setMostrarQR] = useState(false);

    // Cambios de cabecera sin guardar: la lectura en tiempo real no los pisa
    const cabeceraEditadaRef = useRef(false);
    // Para avisar cuando el cliente firma mientras esta pantalla está abierta
    const firmaAnteriorRef = useRef(undefined);

    const totalGeneral = useMemo(() => calcularTotalItems(items), [items]);

    // ======================
    // LECTURA EN TIEMPO REAL
    // ======================
    useEffect(() => {
        const desuscribir = suscribirRetiro(empresaId, retiroId, (data) => {
            if (!cabeceraEditadaRef.current) {
                setCabecera({
                    senores: data.senores || nombreEmpresa,
                    quienRetira: data.quienRetira || "",
                    destinoDeMaterial: data.destinoDeMaterial || "",
                    ordenDeCompra: data.ordenDeCompra || "",
                });
                setIndice(data.indice ?? 0);
            }

            // Si la cabecera ya se guardó antes, no hace falta volver a guardarla para cargar materiales
            if (data.cabeceraGuardada || data.quienRetira || (data.items || []).length > 0) {
                setCabeceraGuardada(true);
            }

            if (firmaAnteriorRef.current === null && data.firma) {
                toast.success(`${retiroId} firmado ✅`);
            }
            firmaAnteriorRef.current = data.firma || null;

            setItems(data.items || []);
            setEstado(data.estado || ESTADO_RETIRO.ABIERTO);
            setFirma(data.firma || null);

            const fecha = timestampADate(data.fechaCreacion);
            if (fecha) setFechaCreacion(fecha);

            if (data.estado === ESTADO_RETIRO.ESPERANDO_FIRMA) setMostrarQR(true);
        });

        return desuscribir;
    }, [empresaId, retiroId, nombreEmpresa]);

    const elegirIndice = (valor) => {
        cabeceraEditadaRef.current = true;
        setIndice(valor);
    };

    // ======================
    // ACCIONES
    // ======================
    const actualizarCampoCabecera = (campo) => (e) => {
        cabeceraEditadaRef.current = true;
        setCabecera((prev) => ({ ...prev, [campo]: e.target.value.toUpperCase() }));
    };

    const actualizarCampoItem = (campo, aMayusculas = false) => (e) => {
        const valor = aMayusculas ? e.target.value.toUpperCase() : e.target.value;
        setNuevoItem((prev) => ({ ...prev, [campo]: valor }));
    };

    const guardarItems = (nuevosItems) => {
        setItems(nuevosItems);
        return actualizarRetiro(empresaId, retiroId, {
            items: nuevosItems,
            totalGeneral: calcularTotalItems(nuevosItems),
        });
    };

    const guardarCabecera = async () => {
        try {
            await actualizarRetiro(empresaId, retiroId, {
                senores: cabecera.senores.toUpperCase(),
                quienRetira: cabecera.quienRetira.toUpperCase(),
                destinoDeMaterial: cabecera.destinoDeMaterial.toUpperCase(),
                ordenDeCompra: cabecera.ordenDeCompra.toUpperCase(),
                indice,
                items,
                estado,
                totalGeneral,
                cabeceraGuardada: true,
            });

            cabeceraEditadaRef.current = false;
            setCabeceraGuardada(true);
            toast.success("CABECERA GUARDADA");
        } catch (error) {
            console.error("Error al guardar la cabecera:", error);
            toast.error("Error al guardar la cabecera");
        }
    };

    const agregarItem = async (e) => {
        e.preventDefault();

        const cantidad = Number(nuevoItem.cantidad);
        const precioLista = Number(nuevoItem.precioLista);
        const descripcion = nuevoItem.descripcion.trim();

        if (!cantidad || !precioLista || !descripcion) {
            toast.error("Todos los campos son obligatorios");
            return;
        }

        const precioUnitario = precioLista * (1 + indice);

        await guardarItems([
            ...items,
            {
                id: crypto.randomUUID(),
                cantidad,
                descripcion,
                precioLista,
                precioUnitario,
                precioTotal: precioUnitario * cantidad,
            },
        ]);

        setNuevoItem(ITEM_VACIO);
    };

    const eliminarItem = (id) => guardarItems(items.filter((item) => item.id !== id));

    const confirmarSolicitudFirma = async () => {
        await actualizarRetiro(empresaId, retiroId, { estado: ESTADO_RETIRO.ESPERANDO_FIRMA });
        toast.success("QR listo para firmar");
        setMostrarConfirmarFirma(false);
        setMostrarQR(true);
    };

    const descargarPdf = async () => {
        // jsPDF + fuentes se descargan recién al pedir el PDF
        const { generarPdfRetiro } = await import("../../services/retiroPdfService");
        generarPdfRetiro({
            retiroId,
            ...cabecera,
            fechaCreacion,
            items,
            totalGeneral,
            firma,
        });
    };

    // ======================
    // RETIRO YA FIRMADO
    // ======================
    if (estado === ESTADO_RETIRO.CERRADO || firma) {
        return (
            <RetiroCerrado
                empresaId={empresaId}
                retiroId={retiroId}
                estado={estado}
                cantidadItems={items.length}
                onDescargarPdf={descargarPdf}
            />
        );
    }

    const urlFirma = `${URL_APP_PRODUCCION}/firmar/${empresaId}/${retiroId}`;
    const esperandoFirma = estado === ESTADO_RETIRO.ESPERANDO_FIRMA;

    return (
        <div className="pagina">
            <CabeceraPagina
                titulo={retiroId}
                extra={<ChipEstado estado={estado} />}
                descripcion="Retiro de materiales"
                volverA={`/cuentas-corrientes/${empresaId}`}
                volverTexto={nombreEmpresa}
            >
                {esperandoFirma && (
                    <button className="btn btn--secundario" onClick={() => setMostrarQR(true)}>
                        <QrCode size={18} />
                        Ver QR de firma
                    </button>
                )}
            </CabeceraPagina>

            <PasosRetiro
                cabeceraGuardada={cabeceraGuardada}
                cantidadItems={items.length}
                estado={estado}
                firmado={Boolean(firma)}
            />

            <div className="retiro-grilla">
                <div className="pagina">
                    {/* CABECERA */}
                    <section className="panel">
                        <div className="panel__cabecera">
                            <h2 className="panel__titulo">Cabecera</h2>
                        </div>

                        <div className="panel__cuerpo cabecera-grilla">
                            {CAMPOS_CABECERA.map(({ campo, etiqueta, soloLectura, ancho }) => (
                                <div className={`campo${ancho ? " cabecera-grilla__ancho" : ""}`} key={campo}>
                                    <label className="campo__etiqueta" htmlFor={`cabecera-${campo}`}>
                                        {etiqueta}
                                    </label>
                                    {soloLectura ? (
                                        <input
                                            id={`cabecera-${campo}`}
                                            className="input numero"
                                            disabled
                                            value={formatearFecha(fechaCreacion)}
                                        />
                                    ) : (
                                        <input
                                            id={`cabecera-${campo}`}
                                            className="input"
                                            value={cabecera[campo]}
                                            onChange={actualizarCampoCabecera(campo)}
                                        />
                                    )}
                                </div>
                            ))}

                            <div className="campo cabecera-grilla__ancho">
                                <span className="campo__etiqueta" id="indice-etiqueta">
                                    Índice sobre precio de lista
                                </span>
                                <div className="segmentado" role="group" aria-labelledby="indice-etiqueta">
                                    {INDICES_PRECIO.map((valor) => (
                                        <button
                                            key={valor}
                                            type="button"
                                            aria-pressed={indice === valor}
                                            className={`segmentado__opcion${
                                                indice === valor ? " segmentado__opcion--activa" : ""
                                            }`}
                                            onClick={() => elegirIndice(valor)}
                                        >
                                            {Math.round(valor * 100)} %
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="panel__pie">
                            <button className="btn btn--primario" onClick={guardarCabecera}>
                                <Save size={17} />
                                Guardar cabecera
                            </button>
                        </div>
                    </section>

                    {/* ITEMS */}
                    <section className="panel">
                        <div className="panel__cabecera">
                            <h2 className="panel__titulo">Materiales que retira</h2>
                        </div>

                        <form className="carga-items" onSubmit={agregarItem}>
                            <div className="campo">
                                <label className="campo__etiqueta" htmlFor="item-cantidad">
                                    Cantidad
                                </label>
                                <input
                                    id="item-cantidad"
                                    className="input numero"
                                    type="number"
                                    inputMode="decimal"
                                    value={nuevoItem.cantidad}
                                    onChange={actualizarCampoItem("cantidad")}
                                    disabled={!cabeceraGuardada}
                                />
                            </div>

                            <div className="campo">
                                <label className="campo__etiqueta" htmlFor="item-descripcion">
                                    Descripción
                                </label>
                                <input
                                    id="item-descripcion"
                                    className="input"
                                    value={nuevoItem.descripcion}
                                    onChange={actualizarCampoItem("descripcion", true)}
                                    disabled={!cabeceraGuardada}
                                />
                            </div>

                            <div className="campo">
                                <label className="campo__etiqueta" htmlFor="item-precio">
                                    Precio de lista
                                </label>
                                <input
                                    id="item-precio"
                                    className="input numero"
                                    type="number"
                                    inputMode="decimal"
                                    value={nuevoItem.precioLista}
                                    onChange={actualizarCampoItem("precioLista")}
                                    disabled={!cabeceraGuardada}
                                />
                            </div>

                            <button
                                type="submit"
                                className="btn btn--primario btn-agregar"
                                disabled={!cabeceraGuardada}
                                title="Agregar ítem"
                                aria-label="Agregar ítem"
                            >
                                <Plus size={20} />
                            </button>

                            {!cabeceraGuardada && (
                                <p className="carga-items__aviso">
                                    <Info size={16} />
                                    Guardá la cabecera para empezar a cargar materiales.
                                </p>
                            )}
                        </form>

                        <TablaItemsRetiro items={items} total={totalGeneral} onEliminar={eliminarItem} />
                    </section>
                </div>

                {/* RESUMEN */}
                <aside className="panel resumen">
                    <div className="panel__cabecera">
                        <h2 className="panel__titulo">Resumen</h2>
                    </div>

                    <div className="resumen__filas">
                        <div className="resumen__fila">
                            <span>Ítems</span>
                            <span>{items.length}</span>
                        </div>
                        <div className="resumen__fila">
                            <span>Índice aplicado</span>
                            <span>{Math.round(indice * 100)} %</span>
                        </div>
                        <div className="resumen__fila">
                            <span>Subtotal</span>
                            <span>$ {formatearMoneda(totalGeneral)}</span>
                        </div>
                        <div className="resumen__fila">
                            <span>IVA {Math.round(IVA * 100)} %</span>
                            <span>$ {formatearMoneda(totalGeneral * IVA)}</span>
                        </div>
                        <div className="resumen__total">
                            <span>Total</span>
                            <span className="resumen__total-valor">$ {formatearMoneda(calcularTotalConIva(totalGeneral))}</span>
                        </div>
                    </div>

                    {estado === ESTADO_RETIRO.ABIERTO && (
                        <div className="resumen__accion">
                            <button
                                className="btn btn--primario btn--grande btn--bloque"
                                onClick={() => setMostrarConfirmarFirma(true)}
                                disabled={items.length === 0}
                            >
                                <PenLine size={18} />
                                Solicitar firma
                            </button>
                            {items.length === 0 && (
                                <p className="resumen__ayuda">Cargá al menos un material para pedir la firma.</p>
                            )}
                        </div>
                    )}
                </aside>
            </div>

            {mostrarConfirmarFirma && (
                <Modal
                    icono={<PenLine size={24} />}
                    titulo="¿Solicitar firma?"
                    onCerrar={() => setMostrarConfirmarFirma(false)}
                    acciones={
                        <>
                            <button className="btn btn--secundario" onClick={() => setMostrarConfirmarFirma(false)}>
                                Cancelar
                            </button>
                            <button className="btn btn--primario" onClick={confirmarSolicitudFirma}>
                                Confirmar
                            </button>
                        </>
                    }
                >
                    <p className="modal__texto">El retiro pasará a estado "esperando firma" y se va a generar un QR.</p>
                </Modal>
            )}

            {mostrarQR && (
                <ModalFirmaQR
                    urlFirma={urlFirma}
                    retiroId={retiroId}
                    quienRetira={cabecera.quienRetira}
                    onCerrar={() => setMostrarQR(false)}
                />
            )}
        </div>
    );
}
