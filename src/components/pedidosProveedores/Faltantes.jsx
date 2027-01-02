import { useEffect, useMemo, useState } from "react";
import { CircleAlert } from "lucide-react";
import EstadoVacio from "../common/EstadoVacio";
import Loader from "../common/Loader";
import AnotarFaltante from "./AnotarFaltante";
import ListaFaltantes from "./ListaFaltantes";
import { suscribirPendientes } from "../../services/faltantesService";
import { prepararIndice } from "../../utils/buscarProductos";

/** Faltantes de un proveedor. `catalogos`: sus listas en uso; null mientras se cargan. */
const Faltantes = ({ proveedor, catalogos }) => {
    const [todos, setTodos] = useState(null); // pendientes de todos los proveedores; null = cargando
    const [fallo, setFallo] = useState(false);

    useEffect(
        () =>
            suscribirPendientes(setTodos, (error) => {
                console.error("Error al cargar los faltantes:", error);
                setFallo(true);
            }),
        []
    );

    // Sin conexión, lo anotado se pierde si se cierra la página antes de que se guarde
    const haySinGuardar = (todos ?? []).some(({ sinGuardar }) => sinGuardar);
    useEffect(() => {
        if (!haySinGuardar) return;
        const avisar = (e) => e.preventDefault();
        window.addEventListener("beforeunload", avisar);
        return () => window.removeEventListener("beforeunload", avisar);
    }, [haySinGuardar]);

    const indice = useMemo(() => prepararIndice(catalogos ?? []), [catalogos]);
    const pendientes = useMemo(
        () => (todos ?? []).filter(({ proveedorId }) => proveedorId === proveedor.id),
        [todos, proveedor.id]
    );

    if (fallo) {
        return (
            <EstadoVacio
                icono={<CircleAlert size={22} />}
                titulo="No se pudieron cargar los faltantes"
                texto="Revisá la conexión y volvé a entrar."
            />
        );
    }
    if (!todos) {
        return (
            <div className="loader-pantalla">
                <Loader />
            </div>
        );
    }

    return (
        <div className="faltantes-columnas">
            <AnotarFaltante proveedor={proveedor} indice={indice} pendientes={pendientes} />
            <ListaFaltantes proveedor={proveedor} pendientes={pendientes} />
        </div>
    );
};

export default Faltantes;
