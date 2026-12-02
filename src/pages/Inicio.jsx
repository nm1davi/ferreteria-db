import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { loginUser } from "../services/authService";
import { notificarError, notificarExito } from "../utils/notificaciones";
import TuercaVidrio from "../components/common/TuercaVidrio";
import { DEMORA_REDIRECCION_MS } from "../constants";

const Inicio = () => {
    const navigate = useNavigate();
    const [usuario, setUsuario] = useState("");
    const [contrasenia, setContrasenia] = useState("");
    const [mostrarContrasenia, setMostrarContrasenia] = useState(false);
    const [ingresando, setIngresando] = useState(false);

    const handleLogin = async (e) => {
        e.preventDefault();
        setIngresando(true);

        try {
            await loginUser(usuario, contrasenia);
            notificarExito("Bienvenido a DB Ferretería 🔧");
            setTimeout(() => navigate("/dashboard"), DEMORA_REDIRECCION_MS);
        } catch {
            notificarError("Datos inválidos, revíselos ⚠️");
            setIngresando(false);
        }
    };

    return (
        <div className="login">
            <div className="login__composicion">
                <TuercaVidrio className="login__tuerca" />

                <div className="login__tarjeta">
                    <img className="login__logo" src="/LOGO-EMPRESA.png" alt="DH Ferretería Industrial" />
                    <h1 className="login__titulo">Ingresar</h1>
                    <p className="login__bajada">Sistema de gestión de DH Ferretería Industrial.</p>

                    <form className="login__form" onSubmit={handleLogin}>
                        <div className="campo">
                            <label className="campo__etiqueta" htmlFor="usuario">
                                Correo electrónico
                            </label>
                            <input
                                id="usuario"
                                className="input"
                                type="email"
                                autoComplete="username"
                                placeholder="nombre@empresa.com"
                                value={usuario}
                                onChange={(e) => setUsuario(e.target.value)}
                            />
                        </div>

                        <div className="campo">
                            <label className="campo__etiqueta" htmlFor="contraseña">
                                Contraseña
                            </label>
                            <div className="input-con-accion">
                                <input
                                    id="contraseña"
                                    className="input"
                                    type={mostrarContrasenia ? "text" : "password"}
                                    autoComplete="current-password"
                                    value={contrasenia}
                                    onChange={(e) => setContrasenia(e.target.value)}
                                />
                                <button
                                    type="button"
                                    className="btn-icono password-toggle"
                                    onClick={() => setMostrarContrasenia((visible) => !visible)}
                                    aria-label={mostrarContrasenia ? "Ocultar contraseña" : "Mostrar contraseña"}
                                >
                                    {mostrarContrasenia ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                        </div>

                        <button className="btn btn--primario btn--grande btn--bloque" type="submit" disabled={ingresando}>
                            <LogIn size={18} />
                            {ingresando ? "Ingresando..." : "Ingresar"}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default Inicio;
