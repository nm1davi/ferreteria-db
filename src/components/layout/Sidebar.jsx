import { NavLink, useNavigate } from "react-router-dom";
import { ClipboardList, FileStack, LayoutDashboard, LogOut, MessageCircle, Truck, UserPlus, Users, Wallet } from "lucide-react";
import { auth } from "../../lib/firebase";
import { logoutUser } from "../../services/authService";
import IndicadorSeguimiento from "../pedidos/IndicadorSeguimiento";

const GRUPOS_MENU = [
    {
        titulo: "General",
        enlaces: [{ to: "/dashboard", texto: "Inicio", Icono: LayoutDashboard }],
    },
    {
        titulo: "Clientes",
        enlaces: [
            { to: "/visualizar-clientes", texto: "Clientes", Icono: Users },
            { to: "/registrar-clientes", texto: "Nuevo cliente", Icono: UserPlus },
        ],
    },
    {
        titulo: "Operaciones",
        enlaces: [
            { to: "/cuentas-corrientes", texto: "Cuentas corrientes", Icono: Wallet, conContador: true },
            { to: "/pedidos-proveedores", texto: "Pedidos a proveedores", Icono: ClipboardList },
            { to: "/trazabilidad-pedidos", texto: "Trazabilidad de pedidos", Icono: Truck, Indicador: IndicadorSeguimiento },
            { to: "/generar-facturas", texto: "Facturas PDF", Icono: FileStack },
            { to: "/enviar-mensaje", texto: "WhatsApp", Icono: MessageCircle },
        ],
    },
];

const claseEnlace = ({ isActive }) => `nav-link${isActive ? " nav-link--activo" : ""}`;

const Sidebar = ({ abierta, retirosAFacturar }) => {
    const navigate = useNavigate();
    const email = auth.currentUser?.email ?? "";

    const salir = async () => {
        await logoutUser();
        navigate("/");
    };

    return (
        <aside className={`sidebar${abierta ? " sidebar--abierta" : ""}`} aria-label="Menú principal">
            <div className="sidebar__marca">
                <img className="sidebar__logo" src="/LOGO-EMPRESA.png" alt="" />
                <div>
                    <p className="sidebar__nombre">DB Ferretería</p>
                    <p className="sidebar__bajada">Gestión interna</p>
                </div>
            </div>

            <nav className="sidebar__nav">
                {GRUPOS_MENU.map(({ titulo, enlaces }) => (
                    <div className="nav-grupo" key={titulo}>
                        <p className="nav-grupo__titulo">{titulo}</p>
                        {enlaces.map(({ to, texto, Icono, conContador, Indicador }) => (
                            <NavLink key={to} to={to} className={claseEnlace} end={to !== "/cuentas-corrientes"}>
                                <Icono size={18} />
                                {texto}
                                {conContador && retirosAFacturar > 0 && (
                                    <span className="badge" title="Retiros a facturar">
                                        {retirosAFacturar}
                                    </span>
                                )}
                                {Indicador && <Indicador />}
                            </NavLink>
                        ))}
                    </div>
                ))}
            </nav>

            <div className="sidebar__pie">
                <div className="avatar" aria-hidden="true">
                    {email.slice(0, 2)}
                </div>
                <div className="sidebar__usuario">
                    <p className="sidebar__usuario-nombre">Sesión iniciada</p>
                    <p className="sidebar__usuario-mail" title={email}>
                        {email}
                    </p>
                </div>
                <button className="btn-icono" onClick={salir} title="Cerrar sesión" aria-label="Cerrar sesión">
                    <LogOut size={18} />
                </button>
            </div>
        </aside>
    );
};

export default Sidebar;
