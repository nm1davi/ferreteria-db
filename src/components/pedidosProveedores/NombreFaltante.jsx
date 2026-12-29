/** Nombre de un producto del catálogo (familia, medida y código) o escrito a mano. */
const NombreFaltante = ({ familia, descripcion, codigo, marca }) => (
    <div className="nombre-faltante">
        {familia ? (
            <>
                {familia} <strong>{descripcion.split("\n")[0]}</strong>
                <small>
                    {marca} · {codigo}
                </small>
            </>
        ) : (
            <>
                <strong>{descripcion}</strong>
                {codigo && (
                    <small>
                        {marca} · {codigo}
                    </small>
                )}
            </>
        )}
    </div>
);

export default NombreFaltante;
