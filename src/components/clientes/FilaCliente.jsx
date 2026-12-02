import { memo } from "react";
import { Check, Copy, Pencil, Trash2 } from "lucide-react";
import { CAMPO_CLIENTE, WHATSAPP_PREFIJO_CLIENTE, WHATSAPP_TEXTO_FACTURA } from "../../constants";
import { IconoWhatsapp } from "../common/Iconos";

const BotonCopiar = ({ copiado, etiqueta, onClick }) => (
    <button
        type="button"
        className="btn-icono btn-icono--chico"
        onClick={onClick}
        title={copiado ? "Copiado" : `Copiar ${etiqueta}`}
        aria-label={`Copiar ${etiqueta}`}
    >
        {copiado ? <Check size={15} color="var(--verde)" /> : <Copy size={15} />}
    </button>
);

/** Una fila de la tabla de clientes. */
const FilaCliente = ({ cliente, campoCopiado, onCopiar, onEditar, onEliminar }) => {
    const razonSocial = cliente[CAMPO_CLIENTE.RAZON_SOCIAL];
    const cuit = cliente[CAMPO_CLIENTE.CUIT];
    const telefono = cliente[CAMPO_CLIENTE.TELEFONO];
    const mail = cliente[CAMPO_CLIENTE.MAIL];
    const tieneMail = mail !== "";

    return (
        <tr>
            <td className="tabla__principal">{razonSocial}</td>

            <td>
                <span className="dato-copiable numero">
                    {cuit}
                    <BotonCopiar
                        copiado={campoCopiado === "cuit"}
                        etiqueta="CUIT"
                        onClick={() => onCopiar(cliente.id, "cuit", cuit)}
                    />
                </span>
            </td>

            <td>
                {telefono === 0 ? (
                    <span className="dato-copiable dato-copiable--vacio">Sin teléfono</span>
                ) : (
                    <span className="dato-copiable numero">
                        {telefono}
                        <a
                            className="btn-icono btn-icono--chico btn-icono--whatsapp"
                            href={`https://wa.me/${WHATSAPP_PREFIJO_CLIENTE}${telefono}?text=${WHATSAPP_TEXTO_FACTURA}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Enviar factura por WhatsApp"
                            aria-label={`Abrir WhatsApp con ${razonSocial}`}
                        >
                            <IconoWhatsapp size={16} />
                        </a>
                    </span>
                )}
            </td>

            <td className="tabla-ocultable">
                {tieneMail ? (
                    <span className="dato-copiable">
                        {mail}
                        <BotonCopiar
                            copiado={campoCopiado === "mail"}
                            etiqueta="mail"
                            onClick={() => onCopiar(cliente.id, "mail", mail)}
                        />
                    </span>
                ) : (
                    <span className="dato-copiable dato-copiable--vacio">Sin mail</span>
                )}
            </td>

            <td>
                <div className="tabla__acciones">
                    <button
                        type="button"
                        className="btn-icono"
                        onClick={() => onEditar(cliente.id)}
                        title="Editar cliente"
                        aria-label={`Editar ${razonSocial}`}
                    >
                        <Pencil size={17} />
                    </button>
                    <button
                        type="button"
                        className="btn-icono btn-icono--peligro"
                        onClick={() => onEliminar(cliente.id, razonSocial)}
                        title="Eliminar cliente"
                        aria-label={`Eliminar ${razonSocial}`}
                    >
                        <Trash2 size={17} />
                    </button>
                </div>
            </td>
        </tr>
    );
};

export default memo(FilaCliente);
