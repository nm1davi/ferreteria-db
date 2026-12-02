import { useEffect, useState } from "react";
import Loader from "./Loader";

const INICIO_FADE_MS = 1500;
const FIN_LOADER_MS = 2000;

/** Muestra el loader animado unos instantes antes de renderizar la pantalla. */
const RouteWrapper = ({ children }) => {
    const [cargando, setCargando] = useState(true);
    const [desvaneciendo, setDesvaneciendo] = useState(false);

    useEffect(() => {
        const timeoutFade = setTimeout(() => setDesvaneciendo(true), INICIO_FADE_MS);
        const timeoutFin = setTimeout(() => setCargando(false), FIN_LOADER_MS);

        return () => {
            clearTimeout(timeoutFade);
            clearTimeout(timeoutFin);
        };
    }, []);

    if (!cargando) return children;

    return (
        <div className={`loader-pantalla${desvaneciendo ? " loader-pantalla--saliendo" : ""}`}>
            <Loader />
        </div>
    );
};

export default RouteWrapper;
