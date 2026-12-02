import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import FormularioCliente, { FORMULARIO_CLIENTE_VACIO } from "../../components/clientes/FormularioCliente";
import {
    crearCliente,
    existeCuit,
    generarIdCliente,
    obtenerUltimoNumeroCliente,
} from "../../services/clientesService";
import { notificarError, notificarExito } from "../../utils/notificaciones";
import { DEMORA_REDIRECCION_MS } from "../../constants";

const RegistrarCliente = () => {
    const navigate = useNavigate();
    const [formulario, setFormulario] = useState(FORMULARIO_CLIENTE_VACIO);
    const [enviando, setEnviando] = useState(false);
    const [ultimoNumero, setUltimoNumero] = useState(0);

    // Último número de cliente (Cliente1, Cliente2...) para generar el próximo ID
    useEffect(() => {
        obtenerUltimoNumeroCliente()
            .then(setUltimoNumero)
            .catch((error) => {
                console.error("Error al obtener último cliente:", error);
                notificarError("Error al conectar con la base de datos 😕");
            });
    }, []);

    const handleSubmit = async (e) => {
        e.preventDefault();

        const { razonSocial, cuit, telefono, mail } = formulario;

        if (!razonSocial.trim() || !cuit.trim() || telefono === "") {
            notificarError("Completá todos los campos obligatorios ⚠️");
            return;
        }

        setEnviando(true);

        try {
            if (await existeCuit(cuit)) {
                notificarError("⚠️ Este CUIT ya está registrado");
                return;
            }

            await crearCliente(generarIdCliente(ultimoNumero + 1), {
                razonSocial: razonSocial.trim(),
                cuit,
                telefono,
                mail: mail.trim(),
            });

            notificarExito("✅ Registro de cliente exitoso");
            setTimeout(() => navigate("/visualizar-clientes"), DEMORA_REDIRECCION_MS);
        } catch (error) {
            console.error("Error al registrar cliente:", error);
            notificarError("❌ Error al registrar. Vuelva a intentarlo.");
        } finally {
            setEnviando(false);
        }
    };

    return (
        <FormularioCliente
            variante="registrar"
            valores={formulario}
            onCambiar={setFormulario}
            onEnviar={handleSubmit}
            enviando={enviando}
        />
    );
};

export default RegistrarCliente;
