import { Percent } from "lucide-react";
import FormularioCondiciones from "./FormularioCondiciones";
import ModalPagina from "./ModalPagina";
import { CONDICIONES_INICIALES } from "../../constants/ordenes";

const ModalCondiciones = ({ proveedor, condiciones, onGuardar, onCerrar }) => (
    <ModalPagina icono={<Percent size={24} />} titulo={`Condiciones de ${proveedor.nombre}`} onCerrar={onCerrar}>
        <FormularioCondiciones
            proveedor={proveedor}
            condiciones={condiciones ?? CONDICIONES_INICIALES}
            onGuardar={onGuardar}
            onCerrar={onCerrar}
        />
    </ModalPagina>
);

export default ModalCondiciones;
