import { useEffect, useMemo, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Menu } from "lucide-react";
import Sidebar from "./Sidebar";
import { suscribirEmpresas, totalRetirosAFacturar } from "../../services/cuentasCorrientesService";

/**
 * Estructura de todas las pantallas internas: menú lateral + contenido.
 * Escucha las empresas en tiempo real y las comparte con las pantallas
 * (contadores de "a facturar") vía `useOutletContext()`.
 */
const AppLayout = () => {
    const { pathname } = useLocation();
    const [menuAbierto, setMenuAbierto] = useState(false);
    const [empresas, setEmpresas] = useState(null); // null = cargando

    useEffect(
        () =>
            suscribirEmpresas(setEmpresas, (error) => {
                console.error("Error al cargar empresas:", error);
                setEmpresas([]);
            }),
        []
    );

    // En el celular, el menú se cierra al cambiar de pantalla
    useEffect(() => setMenuAbierto(false), [pathname]);

    const contexto = useMemo(
        () => ({
            empresas,
            retirosAFacturar: empresas ? totalRetirosAFacturar(empresas) : 0,
        }),
        [empresas]
    );

    return (
        <div className="shell">
            <Sidebar abierta={menuAbierto} retirosAFacturar={contexto.retirosAFacturar} />
            {menuAbierto && <div className="sidebar-fondo" onClick={() => setMenuAbierto(false)} />}

            <div>
                <header className="topbar">
                    <button className="btn-icono" onClick={() => setMenuAbierto(true)} aria-label="Abrir menú">
                        <Menu size={20} />
                    </button>
                    <img className="topbar__logo" src="/LOGO-EMPRESA.png" alt="" />
                    <span className="topbar__nombre">DB Ferretería</span>
                    {contexto.retirosAFacturar > 0 && (
                        <span className="badge" title="Retiros a facturar">
                            {contexto.retirosAFacturar}
                        </span>
                    )}
                </header>

                <main className="contenido">
                    {/* La key fuerza a remontar la pantalla (y su loader) en cada navegación */}
                    <Outlet key={pathname} context={contexto} />
                </main>
            </div>
        </div>
    );
};

export default AppLayout;
