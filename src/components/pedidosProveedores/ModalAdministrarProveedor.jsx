import { useEffect, useState } from "react";
import { Eye, EyeOff, Pencil, Trash2 } from "lucide-react";
import ModalPagina from "./ModalPagina";
import { normalizarNombreProveedor } from "../../services/pedidosService";
import { eliminarProveedor, ocultarProveedor, registrosDe, renombrarProveedor } from "../../services/proveedoresService";
import { claveDeNombre } from "../../utils/nombres";
import { contar } from "../../utils/preciosLista";
import { notificarError, notificarExito } from "../../utils/notificaciones";

const enumerar = (textos) => new Intl.ListFormat("es", { type: "conjunction" }).format(textos);

/** Cambia el nombre de un proveedor, lo oculta o, si no tiene registros, lo elimina. */
const ModalAdministrarProveedor = ({ proveedor, proveedores, conPendientes, onCerrar }) => {
    const { id, oculto } = proveedor;
    const [nombre, setNombre] = useState(proveedor.nombre);
    const [registros, setRegistros] = useState(null); // null = consultando; undefined = no se pudo
    const [confirmando, setConfirmando] = useState(false);
    const [ocupado, setOcupado] = useState(false);

    useEffect(() => {
        let vigente = true;
        registrosDe(id)
            .catch((error) => console.error("Error al consultar los registros del proveedor:", error))
            .then((resultado) => vigente && setRegistros(resultado));
        return () => {
            vigente = false;
        };
    }, [id]);

    const ejecutar = async (accion, mensaje) => {
        setOcupado(true);
        try {
            if ((await accion()) === false) {
                notificarError("Ya tiene registros: no se puede eliminar");
                setRegistros(await registrosDe(id));
                setConfirmando(false);
                setOcupado(false);
                return;
            }
            notificarExito(mensaje);
            onCerrar();
        } catch (error) {
            console.error("Error al cambiar el proveedor:", error);
            notificarError("No se pudo hacer el cambio 😕");
            setOcupado(false);
        }
    };

    const nuevo = normalizarNombreProveedor(nombre);
    const repetido = proveedores.find((otro) => otro.id !== id && claveDeNombre(otro.nombre) === claveDeNombre(nuevo));

    const guardar = (e) => {
        e.preventDefault();
        if (!/[\p{L}\p{N}]/u.test(nuevo)) return notificarError("Ingresá el nombre del proveedor");
        ejecutar(() => renombrarProveedor(id, nuevo).then(() => true), "Nombre actualizado ✅");
    };

    const descartados = registros?.descartados.length ?? 0;

    if (confirmando) {
        return (
            <ModalPagina
                icono={<Trash2 size={24} />}
                tono="peligro"
                titulo="¿Eliminar proveedor?"
                onCerrar={() => !ocupado && setConfirmando(false)}
                acciones={
                    <>
                        <button
                            type="button"
                            className="btn btn--secundario"
                            onClick={() => setConfirmando(false)}
                            disabled={ocupado}
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            className="btn btn--peligro"
                            onClick={() => ejecutar(() => eliminarProveedor(id), "Proveedor eliminado ✅")}
                            disabled={ocupado}
                        >
                            {ocupado ? "Eliminando..." : "Eliminar"}
                        </button>
                    </>
                }
            >
                <p className="modal__texto">
                    Se va a eliminar <strong>{proveedor.nombre}</strong>, con sus condiciones si las tiene. También deja de
                    aparecer en Trazabilidad. No tiene pedidos ni listas.
                    {descartados > 0 &&
                        ` También se borra del historial: ${contar(descartados, "faltante descartado", "faltantes descartados")}.`}
                </p>
            </ModalPagina>
        );
    }

    return (
        <ModalPagina icono={<Pencil size={24} />} titulo="Editar proveedor" onCerrar={() => !ocupado && onCerrar()}>
            <form className="faltante-form" onSubmit={guardar}>
                <label className="campo">
                    <span className="campo__etiqueta">Nombre</span>
                    <input
                        className="input"
                        maxLength={80}
                        autoComplete="off"
                        value={nombre}
                        onChange={(e) => setNombre(e.target.value)}
                    />
                    <span className="campo__ayuda">
                        {repetido
                            ? `Ya existe ${repetido.nombre}${repetido.oculto ? ", que está oculto" : ""}.`
                            : "Conserva todo lo cargado. Los pedidos enviados y los registros de Trazabilidad anteriores siguen con el nombre que tenían."}
                    </span>
                </label>
                <div className="faltante-form__acciones">
                    <button type="button" className="btn btn--secundario" onClick={onCerrar} disabled={ocupado}>
                        Cancelar
                    </button>
                    <button
                        type="submit"
                        className="btn btn--primario"
                        disabled={ocupado || Boolean(repetido) || nuevo === proveedor.nombre}
                    >
                        Guardar nombre
                    </button>
                </div>
            </form>

            <div className="administrar">
                <button
                    type="button"
                    className="btn btn--secundario"
                    disabled={ocupado || (!oculto && conPendientes)}
                    onClick={() =>
                        ejecutar(
                            () => ocultarProveedor(id, !oculto).then(() => true),
                            oculto ? "El proveedor vuelve a estar visible ✅" : "Proveedor oculto ✅"
                        )
                    }
                >
                    {oculto ? <Eye size={18} /> : <EyeOff size={18} />}
                    {oculto ? "Volver a mostrar" : "Ocultar"}
                </button>
                <p className="campo__ayuda">
                    {oculto
                        ? "Vuelve al índice con todo lo que tenía."
                        : conPendientes
                          ? "Tiene pedidos en preparación o faltantes pendientes. Resolvelos antes de ocultarlo."
                          : "Deja de aparecer en este índice y conserva todos sus datos. En Trazabilidad se sigue viendo."}
                </p>
                <button
                    type="button"
                    className="btn btn--secundario administrar__eliminar"
                    disabled={ocupado || registros?.impiden.length !== 0}
                    onClick={() => setConfirmando(true)}
                >
                    <Trash2 size={18} />
                    Eliminar
                </button>
                <p className="campo__ayuda">
                    {registros === null
                        ? "Consultando si tiene registros..."
                        : registros === undefined
                          ? "No se pudo consultar si tiene registros. Revisá la conexión."
                          : registros.impiden.length
                            ? `No se puede eliminar porque tiene ${enumerar(registros.impiden)}.`
                            : descartados
                              ? `Se puede eliminar. Solo tiene ${contar(descartados, "faltante descartado", "faltantes descartados")} en el historial.`
                              : "No tiene registros: se puede eliminar."}
                </p>
            </div>
        </ModalPagina>
    );
};

export default ModalAdministrarProveedor;
