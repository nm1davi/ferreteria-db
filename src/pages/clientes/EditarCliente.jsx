import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import FormularioCliente, { FORMULARIO_CLIENTE_VACIO } from "../../components/clientes/FormularioCliente";
import Loader from "../../components/common/Loader";
import { actualizarCliente, aFormularioCliente, obtenerCliente } from "../../services/clientesService";
import { notificarError, notificarExito } from "../../utils/notificaciones";
import { DEMORA_REDIRECCION_MS } from "../../constants";

const EditarCliente = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const id = searchParams.get("id"); // Ej: "Cliente2"

    const [formulario, setFormulario] = useState(FORMULARIO_CLIENTE_VACIO);
    const [cargando, setCargando] = useState(true);
    const [guardando, setGuardando] = useState(false);

    useEffect(() => {
        if (!id) return;

        const cargarCliente = async () => {
            try {
                const cliente = await obtenerCliente(id);

                if (cliente) {
                    setFormulario(aFormularioCliente(cliente));
                } else {
                    notificarError("El cliente no existe ⚠️");
                    navigate("/visualizar-clientes");
                }
            } catch (error) {
                console.error("Error al obtener cliente:", error);
                notificarError("Error al cargar el cliente 😕");
            } finally {
                setCargando(false);
            }
        };

        cargarCliente();
    }, [id, navigate]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setGuardando(true);

        try {
            await actualizarCliente(id, formulario);
            notificarExito("✅ Cliente actualizado correctamente");
            setTimeout(() => navigate("/visualizar-clientes"), DEMORA_REDIRECCION_MS);
        } catch (error) {
            console.error("Error al actualizar cliente:", error);
            notificarError("❌ Error al actualizar. Vuelva a intentarlo.");
        } finally {
            setGuardando(false);
        }
    };

    if (cargando) {
        return (
            <div className="loader-pantalla">
                <Loader />
            </div>
        );
    }

    return (
        <FormularioCliente
            variante="editar"
            valores={formulario}
            onCambiar={setFormulario}
            onEnviar={handleSubmit}
            enviando={guardando}
        />
    );
};

export default EditarCliente;
