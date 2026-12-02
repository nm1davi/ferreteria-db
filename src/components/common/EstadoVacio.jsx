const EstadoVacio = ({ icono, titulo, texto, children }) => (
    <div className="vacio">
        {icono && <div className="vacio__icono">{icono}</div>}
        <p className="vacio__titulo">{titulo}</p>
        {texto && <p>{texto}</p>}
        {children}
    </div>
);

export default EstadoVacio;
