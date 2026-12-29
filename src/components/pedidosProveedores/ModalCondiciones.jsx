import { Percent } from "lucide-react";
import FormularioCondiciones from "./FormularioCondiciones";
import ModalPagina from "./ModalPagina";
import { CONDICIONES_INICIALES } from "../../constants/ordenes";

const ModalCondiciones = ({ proveedor, condiciones, onCerrar }) => (
    <ModalPagina icono={<Percent size={24} />} titulo={`Condiciones de ${proveedor.nombre}`} onCerrar={onCerrar}>
        <FormularioCondiciones
            proveedor={proveedor}
            condiciones={condiciones ?? CONDICIONES_INICIALES}
            onCerrar={onCerrar}
        />
    </ModalPagina>
);

export default ModalCondiciones;
