import { Link } from "react-router-dom";
import { Save, UserPlus } from "lucide-react";
import CabeceraPagina from "../common/CabeceraPagina";

export const FORMULARIO_CLIENTE_VACIO = {
    razonSocial: "",
    cuit: "",
    telefono: "",
    mail: "",
};

const CAMPOS = [
    {
        id: "razonSocial",
        etiqueta: "Razón social",
        tipo: "text",
        obligatorio: true,
        placeholder: "Ej: Constructora del Sur SA",
    },
    { id: "cuit", etiqueta: "CUIT", tipo: "number", obligatorio: true, placeholder: "Sin guiones", inputMode: "numeric" },
    {
        id: "telefono",
        etiqueta: "Teléfono",
        tipo: "number",
        obligatorio: true,
        placeholder: "Con código de área",
        inputMode: "tel",
    },
    { id: "mail", etiqueta: "Mail", tipo: "email", obligatorio: false, placeholder: "nombre@empresa.com" },
];

// Diferencias entre el alta y la edición de un cliente
const VARIANTES = {
    registrar: {
        titulo: "Nuevo cliente",
        descripcion: "Los campos con * son obligatorios. El CUIT no puede repetirse.",
        volverA: "/dashboard",
        volverTexto: "Inicio",
        textoBoton: "Guardar cliente",
        textoBotonEnviando: "Guardando...",
        IconoBoton: UserPlus,
        marcarObligatorios: true,
    },
    editar: {
        titulo: "Editar cliente",
        descripcion: "Modificá los datos y guardá los cambios.",
        volverA: "/visualizar-clientes",
        volverTexto: "Clientes",
        textoBoton: "Guardar cambios",
        textoBotonEnviando: "Guardando...",
        IconoBoton: Save,
        marcarObligatorios: false,
    },
};

/**
 * Formulario compartido de alta / edición de clientes.
 * @param {"registrar"|"editar"} variante
 */
const FormularioCliente = ({ variante, valores, onCambiar, onEnviar, enviando }) => {
    const config = VARIANTES[variante];
    const { IconoBoton } = config;

    const handleChange = (e) => {
        const { id, value } = e.target;
        onCambiar((prev) => ({ ...prev, [id]: value }));
    };

    return (
        <div className="pagina">
            <CabeceraPagina
                titulo={config.titulo}
                descripcion={config.descripcion}
                volverA={config.volverA}
                volverTexto={config.volverTexto}
            />

            <form className="panel form-cliente" onSubmit={onEnviar}>
                <div className="panel__cuerpo form-grilla">
                    {CAMPOS.map(({ id, etiqueta, tipo, obligatorio, placeholder, inputMode }) => {
                        const requerido = config.marcarObligatorios && obligatorio;
                        return (
                            <div className="campo" key={id}>
                                <label className="campo__etiqueta" htmlFor={id}>
                                    {etiqueta}
                                    {requerido && <span className="campo__requerido">*</span>}
                                </label>
                                <input
                                    id={id}
                                    className="input"
                                    type={tipo}
                                    inputMode={inputMode}
                                    placeholder={placeholder}
                                    value={valores[id]}
                                    onChange={handleChange}
                                    required={requerido}
                                />
                            </div>
                        );
                    })}
                </div>

                <div className="panel__pie">
                    <Link className="btn btn--secundario" to={config.volverA}>
                        Cancelar
                    </Link>
                    <button className="btn btn--primario" type="submit" disabled={enviando}>
                        <IconoBoton size={18} />
                        {enviando ? config.textoBotonEnviando : config.textoBoton}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default FormularioCliente;
