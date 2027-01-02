import { MEDIDAS, MODALIDADES, PERSONALIZADA, PRECIO_POR } from "../../constants/ordenes";
import { nombreDePresentacion } from "../../utils/compra";

const conMayuscula = (texto) => texto[0].toUpperCase() + texto.slice(1);

/** Cómo se compra un producto. `valor.contenido` es el texto que se está escribiendo. */
const CampoModalidad = ({ valor, onCambiar }) => {
    const { modalidad, nombre, contenido, medida, precioPor } = valor;
    const cambiar = (campo) => (e) => onCambiar({ ...valor, [campo]: e.target.value });
    const presentacion = modalidad && nombreDePresentacion(valor);

    return (
        <>
            <div className="linea-form__campos">
                <label className="campo">
                    <span className="campo__etiqueta">Se compra por</span>
                    <select className="input" value={modalidad} onChange={cambiar("modalidad")}>
                        <option value="">Sin configurar</option>
                        {Object.keys(MODALIDADES).map((clave) => (
                            <option key={clave} value={clave}>
                                {conMayuscula(clave)}
                            </option>
                        ))}
                        <option value={PERSONALIZADA}>Personalizada</option>
                    </select>
                </label>
                {modalidad === PERSONALIZADA && (
                    <label className="campo">
                        <span className="campo__etiqueta">Nombre</span>
                        <input
                            className="input"
                            autoComplete="off"
                            value={nombre}
                            onChange={cambiar("nombre")}
                            placeholder="bidón, tira..."
                            maxLength={30}
                        />
                    </label>
                )}
            </div>
            {modalidad && (
                <>
                    <div className="linea-form__campos">
                        <label className="campo">
                            <span className="campo__etiqueta">Contenido de cada {presentacion}</span>
                            <input
                                className="input"
                                inputMode="decimal"
                                autoComplete="off"
                                value={contenido}
                                onChange={cambiar("contenido")}
                                placeholder="Opcional"
                            />
                        </label>
                        <label className="campo">
                            <span className="campo__etiqueta">Medida</span>
                            <select className="input" value={medida} onChange={cambiar("medida")}>
                                {Object.entries(MEDIDAS).map(([clave, [, plural]]) => (
                                    <option key={clave} value={clave}>
                                        {plural}
                                    </option>
                                ))}
                            </select>
                        </label>
                    </div>
                    {contenido.trim() && (
                        <div className="campo">
                            <span className="campo__etiqueta" id="precio-por">
                                El precio de lista es por
                            </span>
                            <div className="segmentado" role="group" aria-labelledby="precio-por">
                                {[
                                    [PRECIO_POR.PRESENTACION, presentacion],
                                    [PRECIO_POR.MEDIDA, MEDIDAS[medida][0]],
                                ].map(([base, texto]) => (
                                    <button
                                        key={base}
                                        type="button"
                                        aria-pressed={precioPor === base}
                                        className={`segmentado__opcion${precioPor === base ? " segmentado__opcion--activa" : ""}`}
                                        onClick={() => onCambiar({ ...valor, precioPor: base })}
                                    >
                                        {texto}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </>
            )}
        </>
    );
};

export default CampoModalidad;
