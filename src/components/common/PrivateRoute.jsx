import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../../lib/firebase";

/** Solo renderiza `children` si hay un usuario logueado; si no, vuelve al login. */
const PrivateRoute = ({ children }) => {
    const [usuario, setUsuario] = useState(null);
    const [verificando, setVerificando] = useState(true);

    useEffect(() => {
        const desuscribir = onAuthStateChanged(auth, (usuarioActual) => {
            setUsuario(usuarioActual);
            setVerificando(false);
        });
        return desuscribir;
    }, []);

    if (verificando) return null;

    return usuario ? children : <Navigate to="/" />;
};

export default PrivateRoute;
