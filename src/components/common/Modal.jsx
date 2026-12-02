import { useEffect } from "react";

/**
 * Diálogo centrado sobre fondo desenfocado. Se cierra con Escape o tocando el fondo.
 * @param {"normal"|"peligro"} tono color del ícono
 */
const Modal = ({ icono, tono = "normal", titulo, children, acciones, onCerrar }) => {
    useEffect(() => {
        if (!onCerrar) return;
        const alPresionar = (e) => e.key === "Escape" && onCerrar();
        window.addEventListener("keydown", alPresionar);
        return () => window.removeEventListener("keydown", alPresionar);
    }, [onCerrar]);

    return (
        <div className="modal-fondo" onClick={onCerrar}>
            <div
                className="modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="modal-titulo"
                onClick={(e) => e.stopPropagation()}
            >
                {icono && (
                    <div className={`modal__icono${tono === "peligro" ? " modal__icono--peligro" : ""}`}>{icono}</div>
                )}
                <h2 id="modal-titulo" className="modal__titulo">
                    {titulo}
                </h2>
                {children}
                {acciones && <div className="modal__acciones">{acciones}</div>}
            </div>
        </div>
    );
};

export default Modal;
