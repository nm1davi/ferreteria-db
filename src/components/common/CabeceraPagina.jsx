import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

/**
 * Título de cada pantalla con descripción, enlace para volver y acciones a la derecha.
 * `extra` se muestra al lado del título (ej: el estado de un retiro).
 */
const CabeceraPagina = ({ titulo, descripcion, volverA, volverTexto, extra, children }) => (
    <header className="pagina-cabecera">
        <div className="pagina-cabecera__textos">
            {volverA && (
                <Link className="pagina-cabecera__volver" to={volverA}>
                    <ArrowLeft size={16} />
                    {volverTexto}
                </Link>
            )}
            <h1 className="pagina-cabecera__titulo">
                {titulo}
                {extra}
            </h1>
            {descripcion && <p className="pagina-cabecera__descripcion">{descripcion}</p>}
        </div>

        {children && <div className="pagina-cabecera__acciones">{children}</div>}
    </header>
);

export default CabeceraPagina;
