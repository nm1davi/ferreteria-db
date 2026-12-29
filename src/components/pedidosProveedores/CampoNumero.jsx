import { useState } from "react";
import { leerNumero, textoCantidad } from "../../utils/valorizacion";

/** Número editable que avisa mientras se escribe. Si queda inválido, al salir vuelve al último valor. */
const CampoNumero = ({ valor, onCambiar, minimo = 0, maximo = 999999, ...props }) => {
    const [texto, setTexto] = useState(null); // null = no se está escribiendo

    const cambiar = (e) => {
        setTexto(e.target.value);
        const numero = leerNumero(e.target.value);
        if (numero !== null && numero >= minimo && numero <= maximo && numero !== valor) onCambiar(numero);
    };

    return (
        <input
            className="input campo-numero"
            inputMode="decimal"
            autoComplete="off"
            value={texto ?? textoCantidad(valor)}
            onFocus={(e) => e.target.select()}
            onChange={cambiar}
            onBlur={() => setTexto(null)}
            onKeyDown={(e) => e.key === "Enter" && e.target.blur()}
            {...props}
        />
    );
};

export default CampoNumero;
