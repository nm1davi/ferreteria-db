import { useState } from "react";
import { Plus, Settings, Trash2 } from "lucide-react";
import ModalPagina from "./ModalPagina";
import { guardarEnvios } from "../../services/enviosService";
import { notificarError, notificarExito } from "../../utils/notificaciones";

const CONTACTO = [
    { campo: "direccion", etiqueta: "Dirección", modo: "text" },
    { campo: "telefono", etiqueta: "Teléfono", modo: "tel" },
    { campo: "correo", etiqueta: "Correo electrónico", modo: "email" },
];

const igual = (a, b) => a.localeCompare(b, "es", { sensitivity: "base" }) === 0;

/** Medios de despacho y datos de contacto de DH. Valen para todos los proveedores. */
const ModalEnvios = ({ envios, onCerrar }) => {
    const [datos, setDatos] = useState(envios);
    const [nuevo, setNuevo] = useState("");
    const [guardando, setGuardando] = useState(false);

    const conNuevo = () => {
        const nombre = nuevo.trim().replace(/\s+/g, " ");
        return !nombre || datos.medios.some((medio) => igual(medio, nombre)) ? datos.medios : [...datos.medios, nombre];
    };
    const agregar = () => {
        setDatos({ ...datos, medios: conNuevo() });
        setNuevo("");
    };

    const guardar = async (e) => {
        e.preventDefault();
        const medios = conNuevo(); // por si quedó escrito sin tocar "Agregar"
        if (!medios.length) return notificarError("Tiene que quedar al menos un medio de despacho");
        setGuardando(true);
        try {
            const contacto = Object.fromEntries(CONTACTO.map(({ campo }) => [campo, datos[campo].trim()]));
            await guardarEnvios({ medios, ...contacto });
            notificarExito("Datos de envío guardados ✅");
            onCerrar();
        } catch (error) {
            console.error("Error al guardar los datos de envío:", error);
            notificarError("Error al guardar los datos de envío 😕");
            setGuardando(false);
        }
    };

    return (
        <ModalPagina
            icono={<Settings size={24} />}
            titulo="Datos de envío"
            onCerrar={() => !guardando && onCerrar()}
        >
            <form className="faltante-form" onSubmit={guardar}>
                <fieldset className="envios__grupo">
                    <legend className="campo__etiqueta">Medios de despacho</legend>
                    <ul className="envios__medios">
                        {datos.medios.map((medio) => (
                            <li key={medio}>
                                {medio}
                                <button
                                    type="button"
                                    className="btn-icono btn-icono--peligro"
                                    aria-label={`Quitar ${medio}`}
                                    onClick={() =>
                                        setDatos({ ...datos, medios: datos.medios.filter((otro) => otro !== medio) })
                                    }
                                >
                                    <Trash2 size={17} />
                                </button>
                            </li>
                        ))}
                    </ul>
                    <div className="envios__nuevo">
                        <input
                            className="input"
                            aria-label="Medio de despacho nuevo"
                            placeholder="Agregar otro"
                            maxLength={40}
                            autoComplete="off"
                            value={nuevo}
                            onChange={(e) => setNuevo(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key !== "Enter") return;
                                e.preventDefault();
                                agregar();
                            }}
                        />
                        <button
                            type="button"
                            className="btn btn--secundario"
                            onClick={agregar}
                            disabled={!nuevo.trim()}
                        >
                            <Plus size={17} />
                            Agregar
                        </button>
                    </div>
                </fieldset>

                <fieldset className="envios__grupo">
                    <legend className="campo__etiqueta">Contacto de DH en el PDF</legend>
                    {CONTACTO.map(({ campo, etiqueta, modo }) => (
                        <label className="campo" key={campo}>
                            <span className="campo__etiqueta">{etiqueta}</span>
                            <input
                                className="input"
                                inputMode={modo}
                                maxLength={80}
                                autoComplete="off"
                                value={datos[campo]}
                                onChange={(e) => setDatos({ ...datos, [campo]: e.target.value })}
                            />
                        </label>
                    ))}
                </fieldset>

                <p className="campo__ayuda">Valen para todos los proveedores.</p>
                <div className="faltante-form__acciones">
                    <button type="button" className="btn btn--secundario" onClick={onCerrar} disabled={guardando}>
                        Cancelar
                    </button>
                    <button type="submit" className="btn btn--primario" disabled={guardando}>
                        {guardando ? "Guardando..." : "Guardar"}
                    </button>
                </div>
            </form>
        </ModalPagina>
    );
};

export default ModalEnvios;
