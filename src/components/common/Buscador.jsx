import { Search } from "lucide-react";

const Buscador = ({ valor, onCambiar, placeholder = "Buscar" }) => (
    <label className="input-con-icono buscador">
        <span className="solo-lectores">{placeholder}</span>
        <Search size={17} />
        <input
            id="buscador"
            className="input"
            type="search"
            placeholder={placeholder}
            value={valor}
            onChange={(e) => onCambiar(e.target.value)}
            autoComplete="off"
        />
    </label>
);

export default Buscador;
