import { useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
    Building2,
    ChevronRight,
    CircleCheck,
    FileStack,
    MessageCircle,
    Receipt,
    UserPlus,
    Users,
    Wallet,
} from "lucide-react";
import TuercaVidrio from "../components/common/TuercaVidrio";
import EstadoVacio from "../components/common/EstadoVacio";
import Loader from "../components/common/Loader";
import { contarClientes } from "../services/clientesService";

const ACCESOS = [
    { to: "/registrar-clientes", titulo: "Nuevo cliente", texto: "Cargar razón social y CUIT", Icono: UserPlus },
    { to: "/visualizar-clientes", titulo: "Clientes", texto: "Buscar, editar y contactar", Icono: Users },
    { to: "/generar-facturas", titulo: "Facturas PDF", texto: "Unir factura y retiros", Icono: FileStack },
    { to: "/enviar-mensaje", titulo: "WhatsApp", texto: "Escribir a cualquier número", Icono: MessageCircle },
];

const saludoSegunHora = (hora) => {
    if (hora < 13) return "Buen día";
    if (hora < 20) return "Buenas tardes";
    return "Buenas noches";
};

const formatoFechaLarga = new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long" });

/** "miércoles, 2 de diciembre" → "Miércoles, 2 de diciembre" */
const fechaLarga = (fecha) => {
    const texto = formatoFechaLarga.format(fecha);
    return texto.charAt(0).toUpperCase() + texto.slice(1);
};

const Kpi = ({ Icono, tono, valor, etiqueta }) => (
    <div className="panel kpi">
        <div className={`kpi__icono${tono ? ` kpi__icono--${tono}` : ""}`}>
            <Icono size={22} />
        </div>
        <div>
            <p className="kpi__valor">{valor}</p>
            <p className="kpi__etiqueta">{etiqueta}</p>
        </div>
    </div>
);

const Dashboard = () => {
    const { empresas, retirosAFacturar } = useOutletContext();
    const [cantidadClientes, setCantidadClientes] = useState(null);

    useEffect(() => {
        contarClientes()
            .then(setCantidadClientes)
            .catch((error) => console.error("Error al contar clientes:", error));
    }, []);

    const pendientesPorEmpresa = useMemo(
        () =>
            (empresas ?? [])
                .filter((empresa) => empresa.retirosAFacturar > 0)
                .sort((a, b) => b.retirosAFacturar - a.retirosAFacturar),
        [empresas]
    );

    const ahora = new Date();
    const cargando = empresas === null;

    const resumen = cargando ? (
        "Cargando el estado de las cuentas corrientes."
    ) : retirosAFacturar > 0 ? (
        <>
            Hay <strong>{retirosAFacturar}</strong> {retirosAFacturar === 1 ? "retiro firmado" : "retiros firmados"}{" "}
            esperando factura en <strong>{pendientesPorEmpresa.length}</strong>{" "}
            {pendientesPorEmpresa.length === 1 ? "empresa" : "empresas"}.
        </>
    ) : (
        "No hay retiros pendientes de facturar. Todas las cuentas corrientes están al día."
    );

    return (
        <div className="pagina">
            <section className="panel hero">
                <div>
                    <p className="hero__fecha">{fechaLarga(ahora)}</p>
                    <h1 className="hero__saludo">{saludoSegunHora(ahora.getHours())}</h1>
                    <p className="hero__resumen">{resumen}</p>
                    <div className="hero__acciones">
                        <Link className="btn btn--primario" to="/cuentas-corrientes">
                            <Wallet size={18} />
                            Ver cuentas corrientes
                        </Link>
                        <Link className="btn btn--secundario" to="/registrar-clientes">
                            <UserPlus size={18} />
                            Nuevo cliente
                        </Link>
                    </div>
                </div>
                <TuercaVidrio className="hero__tuerca" />
            </section>

            <section className="kpis" aria-label="Resumen">
                <Kpi
                    Icono={Receipt}
                    tono="ambar"
                    valor={cargando ? "–" : retirosAFacturar}
                    etiqueta="Retiros a facturar"
                />
                <Kpi
                    Icono={Building2}
                    valor={cargando ? "–" : empresas.length}
                    etiqueta="Empresas con cuenta corriente"
                />
                <Kpi
                    Icono={Users}
                    tono="verde"
                    valor={cantidadClientes ?? "–"}
                    etiqueta="Clientes registrados"
                />
            </section>

            <div className="dashboard-grilla">
                <section className="panel">
                    <div className="panel__cabecera">
                        <h2 className="panel__titulo">Pendientes de facturar</h2>
                        <Link className="enlace" to="/cuentas-corrientes">
                            Ver todas
                        </Link>
                    </div>

                    {cargando ? (
                        <div className="loader-pantalla loader-pantalla--chico">
                            <Loader />
                        </div>
                    ) : pendientesPorEmpresa.length === 0 ? (
                        <EstadoVacio
                            icono={<CircleCheck size={22} />}
                            titulo="Todo facturado"
                            texto="Cuando se firme un retiro, la empresa va a aparecer acá."
                        />
                    ) : (
                        <ul className="lista-pendientes">
                            {pendientesPorEmpresa.map((empresa) => (
                                <li key={empresa.id}>
                                    <Link className="lista-pendientes__item" to={`/cuentas-corrientes/${empresa.id}`}>
                                        <span className="icono-empresa">
                                            <Building2 size={17} />
                                        </span>
                                        <span className="lista-pendientes__empresa">{empresa.nombre}</span>
                                        <span className="chip chip--a-facturar">
                                            {empresa.retirosAFacturar} a facturar
                                        </span>
                                        <ChevronRight size={18} />
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>

                <section className="panel">
                    <div className="panel__cabecera">
                        <h2 className="panel__titulo">Accesos rápidos</h2>
                    </div>
                    <div className="accesos">
                        {ACCESOS.map(({ to, titulo, texto, Icono }) => (
                            <Link key={to} className="acceso" to={to}>
                                <Icono size={22} />
                                <div>
                                    <p className="acceso__titulo">{titulo}</p>
                                    <p className="acceso__texto">{texto}</p>
                                </div>
                            </Link>
                        ))}
                    </div>
                </section>
            </div>
        </div>
    );
};

export default Dashboard;
