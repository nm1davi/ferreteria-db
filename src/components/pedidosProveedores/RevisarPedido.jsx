import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, FileDown, Send, Settings, Share2, Sheet } from "lucide-react";
import ChipOrden from "./ChipOrden";
import ModalEnviar from "./ModalEnviar";
import ModalEnvios from "./ModalEnvios";
import VistaPreviaPdf from "./VistaPreviaPdf";
import { ENVIOS_INICIALES, ESTADO_ORDEN } from "../../constants/ordenes";
import { suscribirEnvios } from "../../services/enviosService";
import { actualizarDespacho, cambiarFecha, completarDespacho, mensajeDeError } from "../../services/ordenesService";
import { descargarBlob } from "../../utils/archivos";
import { formatearFechaIso, hoyArgentina } from "../../utils/diasHabiles";
import { nombreDeArchivo, prepararPedido } from "../../utils/exportarPedido";
import { fechaIsoDeOrden } from "../../utils/ordenes";
import { contar } from "../../utils/preciosLista";
import { notificarError } from "../../utils/notificaciones";

const FECHA_COMPLETA = /^20\d\d-\d\d-\d\d$/; // al escribir el año se pasa por "0002-..."

/** Prepara el PDF y el Excel. `null` mientras se arman: nunca queda a mano un archivo viejo. */
function useArchivos(pedido) {
    const [listos, setListos] = useState(null); // { pedido, archivos }
    const [fallo, setFallo] = useState(false);

    useEffect(() => {
        if (!pedido) return;
        let vigente = true;
        // Se cargan recién acá: el resto del módulo no necesita estas bibliotecas
        Promise.all([import("../../services/pedidoPdfService"), import("../../services/pedidoExcelService")])
            .then(([{ crearPdfPedido }, { crearExcelPedido, TIPO_EXCEL }]) => {
                if (!vigente) return;
                setListos({
                    pedido,
                    archivos: {
                        PDF: new File([crearPdfPedido(pedido)], nombreDeArchivo(pedido, "pdf"), {
                            type: "application/pdf",
                        }),
                        Excel: new File([crearExcelPedido(pedido)], nombreDeArchivo(pedido, "xlsx"), {
                            type: TIPO_EXCEL,
                        }),
                    },
                });
                setFallo(false);
            })
            .catch((error) => {
                if (!vigente) return;
                console.error("Error al preparar los archivos:", error);
                setFallo(true);
            });
        return () => {
            vigente = false;
        };
    }, [pedido]);

    return { archivos: listos?.pedido === pedido ? listos?.archivos ?? null : null, fallo };
}

/** Revisión final: fecha, despacho, vista previa, descarga y envío. `children`: el resumen de importes. */
const RevisarPedido = ({ orden, onVolver, onMarcarEnviado, children }) => {
    const [envios, setEnvios] = useState(null); // null = cargando
    const [falloEnvios, setFalloEnvios] = useState(false);
    const [conPrecios, setConPrecios] = useState(false); // siempre empieza sin precios
    const [ventana, setVentana] = useState(null); // "envios" | "enviar"
    const fechaIso = fechaIsoDeOrden(orden);
    const [fecha, setFecha] = useState(fechaIso);

    useEffect(
        () =>
            suscribirEnvios(setEnvios, (error) => {
                console.error("Error al cargar los datos de envío:", error);
                notificarError("No se pudieron cargar los datos de envío 😕");
                setFalloEnvios(true);
            }),
        []
    );
    useEffect(() => setFecha(fechaIso), [fechaIso]);

    const editable = orden.estado === ESTADO_ORDEN.EN_PREPARACION;
    // Como texto: los archivos se rehacen solo si cambia algo de lo que muestran
    const contacto = envios ?? (falloEnvios ? ENVIOS_INICIALES : null);
    const contenido = contacto && JSON.stringify(prepararPedido(orden, { contacto, conPrecios }));
    const pedido = useMemo(() => contenido && JSON.parse(contenido), [contenido]);
    const { archivos, fallo } = useArchivos(pedido);

    const sinContacto = contacto && !(contacto.direccion && contacto.telefono && contacto.correo);
    const sinCodigo = orden.lineas.filter(({ codigo }) => !codigo).length;
    const conObservaciones = orden.lineas.filter(({ observaciones }) => observaciones).length;
    const { medios } = envios ?? ENVIOS_INICIALES;
    const despachoFijo = !editable && Boolean(orden.despacho);
    const hoy = hoyArgentina();

    const guardarFecha = async (nueva) => {
        setFecha(nueva);
        if (!FECHA_COMPLETA.test(nueva) || nueva === fechaIso) return;
        try {
            await cambiarFecha(orden, nueva);
        } catch (error) {
            console.error("Error al cambiar la fecha:", error);
            notificarError(mensajeDeError(error, "No se pudo cambiar la fecha. Revisá la conexión 😕"));
            setFecha(fechaIso);
        }
    };
    const guardarDespacho = (despacho) =>
        (editable ? actualizarDespacho : completarDespacho)(orden, despacho).catch((error) => {
            console.error("Error al guardar el despacho:", error);
            notificarError(mensajeDeError(error, "No se guardó el medio de despacho 😕"));
        });

    /** Un pedido en preparación no sale sin despacho */
    const conDespacho = (accion) => () =>
        editable && !orden.despacho ? notificarError("Elegí el medio de despacho") : accion();
    const descargar = (formato) => conDespacho(() => descargarBlob(archivos[formato], archivos[formato].name));

    return (
        <>
            <header className="pagina-cabecera">
                <div className="pagina-cabecera__textos">
                    <button type="button" className="pagina-cabecera__volver pedido__volver" onClick={onVolver}>
                        <ArrowLeft size={16} />
                        Volver al pedido
                    </button>
                    <h1 className="pagina-cabecera__titulo">
                        {editable ? "Revisar y enviar" : "Archivos del pedido"}
                        <ChipOrden estado={orden.estado} />
                    </h1>
                    <p className="pagina-cabecera__descripcion">
                        {orden.proveedorNombre} · {formatearFechaIso(fechaIso)} ·{" "}
                        {contar(orden.lineas.length, "producto", "productos")}
                    </p>
                </div>
                {editable && (
                    <div className="pagina-cabecera__acciones">
                        <button
                            type="button"
                            className="btn btn--primario"
                            onClick={conDespacho(onMarcarEnviado)}
                            disabled={orden.sinGuardar}
                        >
                            <Send size={17} />
                            Marcar enviado
                        </button>
                    </div>
                )}
            </header>

            <section className="panel revisar">
                <div className="revisar__campos">
                    <label className="campo">
                        <span className="campo__etiqueta">Fecha del pedido</span>
                        <input
                            type="date"
                            className="input"
                            value={fecha}
                            disabled={!editable}
                            onChange={(e) => guardarFecha(e.target.value)}
                            onBlur={() => !FECHA_COMPLETA.test(fecha) && setFecha(fechaIso)}
                        />
                        {editable && fechaIso !== hoy && (
                            <button type="button" className="revisar__hoy" onClick={() => guardarFecha(hoy)}>
                                Usar la de hoy, {formatearFechaIso(hoy)}
                            </button>
                        )}
                    </label>
                    <label className="campo">
                        <span className="campo__etiqueta">Medio de despacho</span>
                        <select
                            className="input"
                            value={orden.despacho}
                            disabled={despachoFijo}
                            onChange={(e) => guardarDespacho(e.target.value)}
                        >
                            <option value="" disabled>
                                Elegí uno
                            </option>
                            {orden.despacho && !medios.includes(orden.despacho) && <option>{orden.despacho}</option>}
                            {medios.map((medio) => (
                                <option key={medio}>{medio}</option>
                            ))}
                        </select>
                    </label>
                    <label className="campo">
                        <span className="campo__etiqueta">Precios en los archivos</span>
                        <select
                            className="input"
                            value={conPrecios ? "si" : "no"}
                            onChange={(e) => setConPrecios(e.target.value === "si")}
                        >
                            <option value="no">No incluir</option>
                            <option value="si">Incluir precios de lista</option>
                        </select>
                    </label>
                </div>

                <div className="revisar__acciones">
                    <button
                        type="button"
                        className="btn btn--secundario"
                        disabled={!archivos}
                        onClick={descargar("PDF")}
                    >
                        <FileDown size={17} />
                        Descargar PDF
                    </button>
                    <button
                        type="button"
                        className="btn btn--secundario"
                        disabled={!archivos}
                        onClick={descargar("Excel")}
                    >
                        <Sheet size={17} />
                        Descargar Excel
                    </button>
                    <button
                        type="button"
                        className="btn btn--secundario"
                        disabled={!archivos}
                        onClick={conDespacho(() => setVentana("enviar"))}
                    >
                        <Share2 size={17} />
                        WhatsApp o correo
                    </button>
                    <button
                        type="button"
                        className="btn btn--secundario"
                        onClick={() => setVentana("envios")}
                        disabled={!envios}
                    >
                        <Settings size={17} />
                        Datos de envío
                    </button>
                </div>
                <p className="campo__ayuda">
                    {editable
                        ? "Descargar o compartir no marca el pedido como enviado: eso lo confirmás vos."
                        : "Este pedido ya figura como enviado. Para cambiar la fecha o el despacho, usá “Volver a preparación” en el pedido."}
                </p>
            </section>

            <div className="revisar__resumen">{children}</div>

            {(sinContacto || conPrecios || sinCodigo > 0 || conObservaciones > 0) && (
                <ul className="avisos-lista">
                    {conPrecios && (
                        <li>
                            Los archivos incluyen los precios de lista, sin tu descuento y{" "}
                            {orden.condiciones.ivaIncluido ? "con IVA incluido" : "sin IVA"}.
                        </li>
                    )}
                    {sinContacto && <li>Faltan datos de contacto de DH para el PDF. Cargalos en “Datos de envío”.</li>}
                    {sinCodigo > 0 && (
                        <li>
                            {contar(sinCodigo, "producto va", "productos van")} sin código: revisá que el detalle alcance.
                        </li>
                    )}
                    {conObservaciones > 0 && (
                        <li>
                            {contar(conObservaciones, "producto tiene", "productos tienen")} observaciones. Son internas y no
                            salen en los archivos.
                        </li>
                    )}
                </ul>
            )}

            {fallo ? (
                <p className="linea__aviso">No se pudieron preparar los archivos. Revisá la conexión y recargá la página.</p>
            ) : (
                <VistaPreviaPdf archivo={archivos?.PDF ?? null} />
            )}

            {ventana === "envios" && <ModalEnvios envios={envios} onCerrar={() => setVentana(null)} />}
            {ventana === "enviar" && archivos && (
                <ModalEnviar
                    pedido={pedido}
                    archivos={archivos}
                    onCerrar={() => setVentana(null)}
                    onMarcarEnviado={
                        editable
                            ? () => {
                                  setVentana(null);
                                  onMarcarEnviado();
                              }
                            : undefined
                    }
                />
            )}
        </>
    );
};

export default RevisarPedido;
