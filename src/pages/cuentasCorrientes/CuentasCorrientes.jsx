import { useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { Building2, ChevronRight, SearchX } from "lucide-react";
import CabeceraPagina from "../../components/common/CabeceraPagina";
import Buscador from "../../components/common/Buscador";
import EstadoVacio from "../../components/common/EstadoVacio";
import Loader from "../../components/common/Loader";

const CuentasCorrientes = () => {
    // Las empresas llegan en tiempo real desde el layout (mismo dato que el contador del menú)
    const { empresas, retirosAFacturar } = useOutletContext();
    const [busqueda, setBusqueda] = useState("");

    const empresasFiltradas = useMemo(() => {
        const texto = busqueda.toLowerCase();
        return (empresas ?? []).filter((empresa) => empresa.nombre.toLowerCase().includes(texto));
    }, [empresas, busqueda]);

    const descripcion = !empresas
        ? "Cargando..."
        : retirosAFacturar > 0
          ? `${empresas.length} empresas, ${retirosAFacturar} ${retirosAFacturar === 1 ? "retiro" : "retiros"} a facturar`
          : `${empresas.length} empresas, todas al día`;

    return (
        <div className="pagina">
            <CabeceraPagina titulo="Cuentas corrientes" descripcion={descripcion}>
                <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Buscar empresa" />
            </CabeceraPagina>

            <section className="panel">
                {!empresas ? (
                    <div className="loader-pantalla">
                        <Loader />
                    </div>
                ) : empresasFiltradas.length === 0 ? (
                    <EstadoVacio
                        icono={<SearchX size={22} />}
                        titulo="No se encontraron resultados"
                        texto={busqueda ? `Ninguna empresa coincide con "${busqueda}".` : undefined}
                    />
                ) : (
                    <div className="tabla-contenedor">
                        <table className="tabla">
                            <thead>
                                <tr>
                                    <th>Empresa</th>
                                    <th>Retiros a facturar</th>
                                    <th className="alinear-derecha">
                                        <span className="solo-lectores">Acciones</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {empresasFiltradas.map((empresa) => (
                                    <tr key={empresa.id}>
                                        <td>
                                            <span className="celda-empresa tabla__principal">
                                                <span className="icono-empresa">
                                                    <Building2 size={17} />
                                                </span>
                                                {empresa.nombre}
                                            </span>
                                        </td>
                                        <td>
                                            {empresa.retirosAFacturar > 0 ? (
                                                <span className="chip chip--a-facturar">
                                                    {empresa.retirosAFacturar} a facturar
                                                </span>
                                            ) : (
                                                <span className="estado-al-dia">Al día</span>
                                            )}
                                        </td>
                                        <td className="alinear-derecha">
                                            <Link className="btn btn--secundario" to={`/cuentas-corrientes/${empresa.id}`}>
                                                Ver retiros
                                                <ChevronRight size={16} />
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    );
};

export default CuentasCorrientes;
