import { useEffect, useState } from "react";
import { hoyArgentina } from "./diasHabiles";

const INTERVALO_MS = 60 * 1000;

/** Fecha actual en Argentina. Se actualiza sola si la aplicación queda abierta de un día para el otro. */
export const useHoyArgentina = () => {
    const [hoy, setHoy] = useState(() => hoyArgentina());

    useEffect(() => {
        const intervalo = setInterval(() => setHoy(hoyArgentina()), INTERVALO_MS);
        return () => clearInterval(intervalo);
    }, []);

    return hoy;
};
