import { CloudUpload, FileText, X } from "lucide-react";
import { claveArchivo } from "../../utils/archivos";
import { formatearTamanioArchivo } from "../../utils/formato";

const ArchivoItem = ({ archivo, etiquetaEliminar, onEliminar }) => (
    <div className="archivo-item">
        <FileText size={20} />
        <div className="archivo-info">
            <span className="archivo-nombre">{archivo.name}</span>
            <span className="archivo-size">{formatearTamanioArchivo(archivo.size)}</span>
        </div>
        <button
            type="button"
            className="btn-icono btn-icono--chico btn-icono--peligro"
            onClick={onEliminar}
            aria-label={etiquetaEliminar}
            title="Quitar"
        >
            <X size={16} />
        </button>
    </div>
);

/**
 * Panel con una zona para elegir (o arrastrar) PDFs y la lista de archivos elegidos.
 * Si `etiquetaEliminar` no se pasa, se usa "Eliminar <nombre>".
 */
const SelectorPdf = ({
    id,
    titulo,
    descripcion,
    textoZona,
    inputRef,
    multiple = false,
    archivos,
    mensajeVacio,
    onSeleccionar,
    onEliminar,
    etiquetaEliminar,
}) => (
    <section className="panel">
        <div className="panel__cabecera">
            <div>
                <h2 className="panel__titulo">{titulo}</h2>
                <p className="campo__ayuda">{descripcion}</p>
            </div>
        </div>

        <div className="panel__cuerpo">
            <div className="zona-carga">
                <input
                    ref={inputRef}
                    className="zona-carga__input"
                    name={id}
                    id={id}
                    type="file"
                    accept="application/pdf,.pdf"
                    multiple={multiple}
                    onChange={onSeleccionar}
                    aria-label={titulo}
                />
                <div className="zona-carga__icono">
                    <CloudUpload size={24} />
                </div>
                <p className="zona-carga__titulo">{textoZona}</p>
                <p className="zona-carga__texto">Hacé clic o arrastrá el archivo acá</p>
            </div>

            <div className="lista-archivos">
                {archivos.length === 0 ? (
                    <p className="archivo-vacio">{mensajeVacio}</p>
                ) : (
                    archivos.map((archivo) => {
                        const clave = claveArchivo(archivo);
                        return (
                            <ArchivoItem
                                key={clave}
                                archivo={archivo}
                                etiquetaEliminar={etiquetaEliminar ?? `Eliminar ${archivo.name}`}
                                onEliminar={() => onEliminar(clave)}
                            />
                        );
                    })
                )}
            </div>
        </div>
    </section>
);

export default SelectorPdf;
