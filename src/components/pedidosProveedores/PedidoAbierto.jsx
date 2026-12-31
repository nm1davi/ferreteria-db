import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CircleAlert, FileText, Pencil, PencilLine, Percent, RotateCcw, Send, ShoppingCart, Trash2 } from "lucide-react";
import EstadoVacio from "../common/EstadoVacio";
import Loader from "../common/Loader";
import BuscadorAgregar from "./BuscadorAgregar";
import ChipOrden from "./ChipOrden";
import FaltantesDelPedido from "./FaltantesDelPedido";
import FormularioLinea from "./FormularioLinea";
import LineaPedido from "./LineaPedido";
import ModalCondiciones from "./ModalCondiciones";
import ModalEliminarPedido from "./ModalEliminarPedido";
import ModalPagina from "./ModalPagina";
import ResumenPedido from "./ResumenPedido";
import RevisarPedido from "./RevisarPedido";
import { CONDICIONES_INICIALES, ESTADO_ORDEN } from "../../constants/ordenes";
import { suscribirPendientes } from "../../services/faltantesService";
import {
    actualizarCondiciones,
    actualizarLinea,
    actualizarPrecios,
    agregarAMano,
    cambiarCantidadEn,
    enviarOrden,
    mensajeDeError,
    quitarLinea,
    reabrirOrden,
    sumarProducto,
    suscribirOrden,
} from "../../services/ordenesService";
import { recordarModalidad, suscribirModalidades } from "../../services/modalidadesService";
import { prepararIndice } from "../../utils/buscarProductos";
import { nombreUsuario, textoMomento } from "../../utils/faltantes";
import { fechaDeOrden, idDeProducto } from "../../utils/ordenes";
import { contar, textoPrecio } from "../../utils/preciosLista";
import { useCatalogos } from "../../utils/useCatalogos";
import { condicionesDePedido, textoCantidad, valorizar } from "../../utils/valorizacion";
import { notificarError, notificarExito } from "../../utils/notificaciones";

const PANEL = { BUSCAR: "buscar", FALTANTES: "faltantes", PEDIDO: "pedido" };
const TIENE_TEXTO = /[\p{L}\p{N}]/u;
const claveDe = ({ catalogoId, codigo }) => `${catalogoId}|${codigo}`;

/**
 * Pedido abierto: a la izquierda se busca o se eligen faltantes y a la derecha está el pedido.
 * `revisando` muestra en su lugar los archivos y el envío. Cada cambio se guarda solo. `condiciones`: { proveedorId: condiciones }, null mientras cargan.
 */
const PedidoAbierto = ({ ordenId, condiciones, revisando, onRevisar, onVolver }) => {
    const [orden, setOrden] = useState(undefined); // undefined = cargando, null = no existe
    const [fallo, setFallo] = useState(false);
    const [pendientes, setPendientes] = useState([]);
    const [panel, setPanel] = useState(PANEL.BUSCAR);
    const [aMano, setAMano] = useState(null); // texto del producto que se agrega a mano
    const [modalidades, setModalidades] = useState({}); // ID del producto → modalidad de compra recordada
    const [ventana, setVentana] = useState(null); // { tipo: "linea", linea } | { tipo: "enviar" | "reabrir" | "condiciones" | "eliminar" }
    const [ocupado, setOcupado] = useState(false);

    useEffect(
        () =>
            suscribirOrden(ordenId, setOrden, (error) => {
                console.error("Error al cargar el pedido:", error);
                setFallo(true);
            }),
        [ordenId]
    );
    useEffect(
        () =>
            suscribirPendientes(setPendientes, (error) => {
                console.error("Error al cargar los faltantes:", error);
                notificarError("Error al cargar los faltantes 😕");
            }),
        []
    );

    const sinGuardar = Boolean(orden?.sinGuardar);
    useEffect(() => {
        if (!sinGuardar) return;
        const avisar = (e) => e.preventDefault();
        window.addEventListener("beforeunload", avisar);
        return () => window.removeEventListener("beforeunload", avisar);
    }, [sinGuardar]);

    const proveedorId = orden?.proveedorId;
    const { cargados } = useCatalogos(proveedorId);
    useEffect(() => {
        if (!proveedorId) return;
        return suscribirModalidades(proveedorId, setModalidades, (error) =>
            console.error("Error al cargar las modalidades de compra:", error)
        );
    }, [proveedorId]);
    const recordadaDe = (producto) => (producto.codigo && modalidades[idDeProducto(producto)]) || null;
    const indice = useMemo(() => prepararIndice(cargados ?? []), [cargados]);
    const precios = useMemo(
        () =>
            new Map(
                (cargados ?? []).flatMap(({ catalogoId, productos }) =>
                    productos.map(({ codigo, precio }) => [claveDe({ catalogoId, codigo }), precio])
                )
            ),
        [cargados]
    );
    const faltantes = useMemo(
        () => pendientes.filter((faltante) => faltante.proveedorId === proveedorId && !faltante.pedidoId),
        [pendientes, proveedorId]
    );
    const anotados = useMemo(() => new Set(faltantes.filter(({ codigo }) => codigo).map(claveDe)), [faltantes]);
    const cantidades = useMemo(() => {
        const mapa = new Map();
        (orden?.lineas ?? [])
            .filter(({ codigo }) => codigo)
            .forEach((linea) => mapa.set(claveDe(linea), (mapa.get(claveDe(linea)) ?? 0) + linea.cantidad));
        return mapa;
    }, [orden]);

    // Al eliminarlo desaparece un instante antes de volver a la ficha
    const eliminando = orden === null && ventana?.tipo === "eliminar";
    if (fallo || (orden === null && !eliminando)) {
        return (
            <EstadoVacio
                icono={<CircleAlert size={22} />}
                titulo={fallo ? "No se pudo cargar el pedido" : "Este pedido ya no existe"}
            >
                <button type="button" className="btn btn--primario" onClick={() => onVolver()}>
                    Volver
                </button>
            </EstadoVacio>
        );
    }
    if (!orden) {
        return (
            <div className="loader-pantalla">
                <Loader />
            </div>
        );
    }

    const { lineas } = orden;
    const editable = orden.estado === ESTADO_ORDEN.EN_PREPARACION;
    const proveedor = { id: orden.proveedorId, nombre: orden.proveedorNombre };
    const configuradas = condiciones?.[proveedorId];
    const difieren =
        editable &&
        configuradas &&
        JSON.stringify(condicionesDePedido(configuradas)) !== JSON.stringify(condicionesDePedido(orden.condiciones));
    const valores = valorizar(lineas, orden.condiciones);
    // Primero lo que falta resolver
    const ordenadas = [...lineas.filter(({ precio }) => precio === null), ...lineas.filter(({ precio }) => precio !== null)];
    const conOtroPrecio = editable
        ? lineas
              .filter(({ codigo, precioManual }) => codigo && !precioManual)
              .map((linea) => ({ id: linea.id, anterior: linea.precio, precio: precios.get(claveDe(linea)) ?? null }))
              .filter(({ anterior, precio }) => precio !== null && precio !== anterior)
        : [];

    // Los cambios se ven al instante y se guardan solos; acá solo se avisa si el servidor los rechaza
    const guardar = (operacion) =>
        operacion.catch((error) => {
            console.error("Error al guardar el pedido:", error);
            notificarError(mensajeDeError(error, "No se guardó el último cambio 😕"));
        });

    const quitar = async (linea) => {
        try {
            await quitarLinea(orden, linea);
            if (linea.faltantes.length) notificarExito("Quitado: el faltante volvió a pendientes");
        } catch (error) {
            console.error("Error al quitar el producto:", error);
            notificarError(mensajeDeError(error, "No se pudo quitar. Revisá la conexión 😕"));
        }
    };

    const cambiarEstado = async (accion, exito) => {
        setOcupado(true);
        try {
            await accion(orden);
            notificarExito(exito);
            setVentana(null);
            if (revisando) onRevisar(false);
        } catch (error) {
            console.error("Error al cambiar el estado:", error);
            notificarError(mensajeDeError(error, "No se pudo cambiar el estado. Revisá la conexión 😕"));
        } finally {
            setOcupado(false);
        }
    };

    const PESTANIAS = [
        { valor: PANEL.BUSCAR, texto: "Buscar" },
        { valor: PANEL.FALTANTES, texto: `Faltantes (${faltantes.length})` },
        { valor: PANEL.PEDIDO, texto: `Pedido (${lineas.length})` },
    ];

    const renderCarga = () => {
        if (panel === PANEL.FALTANTES) {
            return <FaltantesDelPedido orden={orden} faltantes={faltantes} indice={indice} recordadaDe={recordadaDe} />;
        }
        if (aMano !== null) {
            return (
                <FormularioLinea
                    producto={{ descripcion: aMano }}
                    inicial={{ cantidad: 1 }}
                    textoGuardar="Agregar"
                    onGuardar={(datos) => {
                        guardar(agregarAMano(orden, datos));
                        setAMano(null);
                    }}
                    onCancelar={() => setAMano(null)}
                />
            );
        }
        return (
            <BuscadorAgregar
                indice={indice}
                cantidades={cantidades}
                anotados={anotados}
                onElegir={(producto) => guardar(sumarProducto(orden, producto, recordadaDe(producto)))}
            >
                {(texto) =>
                    (TIENE_TEXTO.test(texto) || !indice.length) && (
                        <button
                            type="button"
                            className="btn btn--secundario anotar__manual"
                            onClick={() => setAMano(texto)}
                        >
                            <PencilLine size={17} />
                            <span>{texto ? `Agregar “${texto}” a mano` : "Agregar un producto a mano"}</span>
                        </button>
                    )
                }
            </BuscadorAgregar>
        );
    };

    // Las condiciones guardadas desde el pedido valen también para él; su descuento propio solo cambia si se lo tocó
    const aplicarCondiciones = (nuevas) => {
        const cambioDescuento = nuevas.descuento !== (configuradas ?? CONDICIONES_INICIALES).descuento;
        const { descuento } = cambioDescuento ? nuevas : orden.condiciones;
        return guardar(actualizarCondiciones(orden, { ...nuevas, descuento }));
    };

    const renderResumen = (onDescuento) => (
        <ResumenPedido
            valores={valores}
            condiciones={orden.condiciones}
            presupuesto={configuradas ?? CONDICIONES_INICIALES}
            onDescuento={onDescuento}
        />
    );

    return (
        <>
            {revisando && lineas.length > 0 ? (
                <RevisarPedido
                    orden={orden}
                    onVolver={() => onRevisar(false)}
                    onMarcarEnviado={() => setVentana({ tipo: "enviar" })}
                >
                    {renderResumen()}
                </RevisarPedido>
            ) : (
                <>
                    <header className="pagina-cabecera">
                        <div className="pagina-cabecera__textos">
                            <button type="button" className="pagina-cabecera__volver pedido__volver" onClick={() => onVolver(proveedorId)}>
                                <ArrowLeft size={16} />
                                {orden.proveedorNombre}
                            </button>
                            <h1 className="pagina-cabecera__titulo">
                                Pedido del {fechaDeOrden(orden)}
                                <ChipOrden estado={orden.estado} />
                            </h1>
                            <p className="pagina-cabecera__descripcion" role="status">
                                {orden.proveedorNombre} ·{" "}
                                {editable
                                    ? sinGuardar
                                        ? "Guardando..."
                                        : "Guardado"
                                    : `Enviado el ${textoMomento(orden.envio.fecha)}, ${nombreUsuario(orden.envio.usuario)}`}
                            </p>
                        </div>
                        <div className="pagina-cabecera__acciones">
                            <button
                                type="button"
                                className="btn btn--secundario"
                                onClick={() => setVentana({ tipo: "eliminar" })}
                            >
                                <Trash2 size={17} />
                                Eliminar
                            </button>
                            {editable ? (
                                <>
                                    <button
                                        type="button"
                                        className="btn btn--secundario"
                                        onClick={() => setVentana({ tipo: "condiciones" })}
                                    >
                                        <Percent size={17} />
                                        Condiciones
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn--primario"
                                        disabled={!lineas.length}
                                        onClick={() => onRevisar(true)}
                                    >
                                        <FileText size={17} />
                                        Revisar y enviar
                                    </button>
                                </>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        className="btn btn--secundario"
                                        onClick={() => setVentana({ tipo: "reabrir" })}
                                    >
                                        <RotateCcw size={17} />
                                        Volver a preparación
                                    </button>
                                    <button type="button" className="btn btn--primario" onClick={() => onRevisar(true)}>
                                        <FileText size={17} />
                                        Ver archivos
                                    </button>
                                </>
                            )}
                        </div>
                    </header>

                    {editable && condiciones && !configuradas && (
                        <div className="avisos-lista aviso-accion">
                            <span>{orden.proveedorNombre} no tiene condiciones comerciales configuradas.</span>
                            <button
                                type="button"
                                className="btn btn--secundario"
                                onClick={() => setVentana({ tipo: "condiciones" })}
                            >
                                Configurar
                            </button>
                        </div>
                    )}
                    {difieren && (
                        <div className="avisos-lista aviso-accion">
                            <span>
                                Las condiciones de {orden.proveedorNombre} son {textoCantidad(configuradas.descuento)} % de
                                descuento, {configuradas.ivaIncluido ? "con IVA incluido" : "más IVA"} (
                                {textoCantidad(condicionesDePedido(configuradas).alicuotaIva)} %). Este pedido usa otras.
                            </span>
                            <button
                                type="button"
                                className="btn btn--secundario"
                                onClick={() => guardar(actualizarCondiciones(orden, configuradas))}
                            >
                                Usar las del proveedor
                            </button>
                        </div>
                    )}
                    {conOtroPrecio.length > 0 && (
                        <div className="avisos-lista aviso-accion">
                            <span>
                                {contar(conOtroPrecio.length, "producto tiene", "productos tienen")} otro precio en la lista en uso.
                            </span>
                            <button
                                type="button"
                                className="btn btn--secundario"
                                onClick={() => guardar(actualizarPrecios(orden, conOtroPrecio))}
                            >
                                Actualizar precios
                            </button>
                        </div>
                    )}

                    <div className={`pedido-columnas${editable ? "" : " pedido-columnas--enviado"}`} data-panel={panel}>
                        {editable && (
                            <div className="segmentado pedido-pestanias" role="group" aria-label="Panel">
                                {PESTANIAS.map(({ valor, texto }) => (
                                    <button
                                        key={valor}
                                        type="button"
                                        aria-pressed={panel === valor}
                                        data-valor={valor}
                                        className={`segmentado__opcion${panel === valor ? " segmentado__opcion--activa" : ""}`}
                                        onClick={() => setPanel(valor)}
                                    >
                                        {texto}
                                    </button>
                                ))}
                            </div>
                        )}

                        {editable && <section className="panel pedido-carga">{renderCarga()}</section>}

                        <section className="panel pedido-lineas">
                            <h2 className="panel__titulo">En el pedido ({lineas.length})</h2>
                            {valores.sinPrecio > 0 && (
                                <p className="linea__aviso">
                                    {contar(valores.sinPrecio, "producto", "productos")} sin precio: no{" "}
                                    {valores.sinPrecio === 1 ? "suma" : "suman"} al total.
                                </p>
                            )}
                            {lineas.length ? (
                                <ul className="lineas">
                                    {ordenadas.map((linea) => (
                                        <LineaPedido
                                            key={linea.id}
                                            linea={linea}
                                            {...(editable && {
                                                onSumar: (n) => guardar(cambiarCantidadEn(orden, linea.id, n)),
                                                onCantidad: (cantidad) => guardar(actualizarLinea(orden, linea.id, { cantidad })),
                                                onEditar: () => setVentana({ tipo: "linea", linea }),
                                                onQuitar: () => quitar(linea),
                                            })}
                                        />
                                    ))}
                                </ul>
                            ) : (
                                <EstadoVacio
                                    icono={<ShoppingCart size={22} />}
                                    titulo="Todavía no agregaste productos"
                                    texto="Buscá un producto y tocá su medida: cada toque suma uno."
                                />
                            )}
                        </section>
                    </div>

                    {renderResumen(
                        editable
                            ? (descuento) => guardar(actualizarCondiciones(orden, { ...orden.condiciones, descuento }))
                            : undefined
                    )}
                </>
            )}

            {ventana?.tipo === "linea" && (
                <ModalPagina icono={<Pencil size={24} />} titulo="Editar producto" onCerrar={() => setVentana(null)}>
                    <FormularioLinea
                        producto={ventana.linea}
                        precioLista={ventana.linea.codigo && !ventana.linea.precioManual ? ventana.linea.precio : null}
                        inicial={ventana.linea}
                        recordada={recordadaDe(ventana.linea)}
                        onRecordar={(compra) => guardar(recordarModalidad(proveedorId, ventana.linea, compra))}
                        textoGuardar="Guardar"
                        onGuardar={(datos) => {
                            const precioManual =
                                datos.precio !== null && (ventana.linea.precioManual || ventana.linea.precio === null);
                            guardar(actualizarLinea(orden, ventana.linea.id, { ...datos, precioManual }));
                            setVentana(null);
                        }}
                        onCancelar={() => setVentana(null)}
                    >
                        <button
                            type="button"
                            className="btn btn--secundario linea-form__quitar"
                            onClick={() => {
                                quitar(ventana.linea);
                                setVentana(null);
                            }}
                        >
                            <Trash2 size={17} />
                            Quitar del pedido
                        </button>
                    </FormularioLinea>
                </ModalPagina>
            )}

            {ventana?.tipo === "condiciones" && (
                <ModalCondiciones
                    proveedor={proveedor}
                    condiciones={configuradas}
                    onGuardar={aplicarCondiciones}
                    onCerrar={() => setVentana(null)}
                />
            )}

            {ventana?.tipo === "eliminar" && (
                <ModalEliminarPedido
                    orden={orden}
                    onEliminado={() => onVolver(proveedorId)}
                    onCerrar={() => setVentana(null)}
                />
            )}

            {(ventana?.tipo === "enviar" || ventana?.tipo === "reabrir") && (
                <ModalPagina
                    icono={ventana.tipo === "enviar" ? <Send size={24} /> : <RotateCcw size={24} />}
                    titulo={ventana.tipo === "enviar" ? "¿Marcar como enviado?" : "¿Volver a preparación?"}
                    onCerrar={() => !ocupado && setVentana(null)}
                    acciones={
                        <>
                            <button className="btn btn--secundario" onClick={() => setVentana(null)} disabled={ocupado}>
                                Cancelar
                            </button>
                            <button
                                className="btn btn--primario"
                                disabled={ocupado}
                                onClick={() =>
                                    ventana.tipo === "enviar"
                                        ? cambiarEstado(enviarOrden, "Pedido enviado ✅")
                                        : cambiarEstado(reabrirOrden, "El pedido volvió a preparación")
                                }
                            >
                                {ocupado ? "Guardando..." : "Confirmar"}
                            </button>
                        </>
                    }
                >
                    <p className="modal__texto">
                        {ventana.tipo === "enviar" ? (
                            <>
                                {contar(lineas.length, "producto", "productos")} por{" "}
                                <strong>{textoPrecio(valores.total)}</strong>
                                {valores.sinPrecio > 0 && `, con ${valores.sinPrecio} sin precio`}. Despacho:{" "}
                                {orden.despacho}. Confirmalo cuando ya se lo hayas mandado al proveedor: quedan fijos los
                                precios y el descuento, sus faltantes pasan a atendidos y queda registrado en Trazabilidad
                                con salida hoy.
                            </>
                        ) : (
                            "Vas a poder editarlo de nuevo y sus faltantes dejan de figurar como atendidos. Su registro en Trazabilidad se conserva: al enviarlo otra vez se actualiza la fecha de salida, sin duplicarse."
                        )}
                    </p>
                </ModalPagina>
            )}
        </>
    );
};

export default PedidoAbierto;
