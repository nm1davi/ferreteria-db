import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { ToastContainer } from "react-toastify";

import "react-toastify/dist/ReactToastify.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/componentes.css";
import "./styles/layout.css";
import "./styles/paginas.css";

import IndicadorEntorno from "./components/common/IndicadorEntorno";
import PrivateRoute from "./components/common/PrivateRoute";
import RouteWrapper from "./components/common/RouteWrapper";
import AppLayout from "./components/layout/AppLayout";
import Inicio from "./pages/Inicio";
import Dashboard from "./pages/Dashboard";
import RegistrarCliente from "./pages/clientes/RegistrarCliente";
import VisualizarClientes from "./pages/clientes/VisualizarClientes";
import EditarCliente from "./pages/clientes/EditarCliente";
import GenerarFacturas from "./pages/GenerarFacturas";
import EnvioDeMensaje from "./pages/EnvioDeMensaje";
import CuentasCorrientes from "./pages/cuentasCorrientes/CuentasCorrientes";
import RetirosCliente from "./pages/cuentasCorrientes/RetirosCliente";
import TrazabilidadPedidos from "./pages/pedidos/TrazabilidadPedidos";

// Pantallas con librerías pesadas (QR, firma digital): se descargan solo al entrar
const RetiroDetalle = lazy(() => import("./pages/cuentasCorrientes/RetiroDetalle"));
const PantallaFirma = lazy(() => import("./pages/cuentasCorrientes/PantallaFirma"));
const PedidosProveedores = lazy(() => import("./pages/pedidosProveedores/PedidosProveedores"));

/**
 * Pantallas internas (requieren login y usan el menú lateral).
 * `conLoader`: muestra el loader animado de RouteWrapper antes de la pantalla.
 */
const RUTAS_PROTEGIDAS = [
    { path: "/dashboard", Pantalla: Dashboard, conLoader: false },
    { path: "/registrar-clientes", Pantalla: RegistrarCliente, conLoader: true },
    { path: "/visualizar-clientes", Pantalla: VisualizarClientes, conLoader: true },
    { path: "/editar-clientes", Pantalla: EditarCliente, conLoader: true },
    { path: "/generar-facturas", Pantalla: GenerarFacturas, conLoader: true },
    { path: "/enviar-mensaje", Pantalla: EnvioDeMensaje, conLoader: true },
    { path: "/cuentas-corrientes", Pantalla: CuentasCorrientes, conLoader: true },
    { path: "/cuentas-corrientes/:empresaId", Pantalla: RetirosCliente, conLoader: true },
    { path: "/cuentas-corrientes/:empresaId/:retiroId", Pantalla: RetiroDetalle, conLoader: false },
    { path: "/trazabilidad-pedidos", Pantalla: TrazabilidadPedidos, conLoader: false },
    { path: "/pedidos-proveedores", Pantalla: PedidosProveedores, conLoader: false },
];

function App() {
    return (
        <>
            <IndicadorEntorno />
            <Suspense fallback={null}>
                <Routes>
                    {/* Login */}
                    <Route path="/" element={<Inicio />} />

                    <Route
                        element={
                            <PrivateRoute>
                                <AppLayout />
                            </PrivateRoute>
                        }
                    >
                        {RUTAS_PROTEGIDAS.map(({ path, Pantalla, conLoader }) => (
                            <Route
                                key={path}
                                path={path}
                                element={
                                    conLoader ? (
                                        <RouteWrapper>
                                            <Pantalla />
                                        </RouteWrapper>
                                    ) : (
                                        <Pantalla />
                                    )
                                }
                            />
                        ))}
                    </Route>

                    {/* Pública: se abre desde el QR para firmar en el celular */}
                    <Route path="/firmar/:empresaId/:retiroId" element={<PantallaFirma />} />
                </Routes>
            </Suspense>

            <ToastContainer
                position="top-center"
                autoClose={2000}
                hideProgressBar
                newestOnTop
                closeOnClick
                draggable
                pauseOnHover
                theme="dark"
            />
        </>
    );
}

export default App;
