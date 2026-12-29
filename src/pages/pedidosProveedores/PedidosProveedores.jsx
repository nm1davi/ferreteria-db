import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CircleAlert, FileUp } from "lucide-react";
import CabeceraPagina from "../../components/common/CabeceraPagina";
import EstadoVacio from "../../components/common/EstadoVacio";
import Loader from "../../components/common/Loader";
import BuscadorProductos from "../../components/pedidosProveedores/BuscadorProductos";
import Faltantes from "../../components/pedidosProveedores/Faltantes";
import Ordenes from "../../components/pedidosProveedores/Ordenes";
import PedidoAbierto from "../../components/pedidosProveedores/PedidoAbierto";
import RevisionLista from "../../components/pedidosProveedores/RevisionLista";
import TarjetaCatalogo from "../../components/pedidosProveedores/TarjetaCatalogo";
import { PROVEEDORES_CON_CATALOGO } from "../../constants/catalogos";
import { obtenerProductos, suscribirCatalogos } from "../../services/catalogosService";
import { suscribirCondiciones } from "../../services/condicionesService";
import { notificarError } from "../../utils/notificaciones";
import { contar } from "../../utils/preciosLista";
import "../../styles/pedidosProveedores.css";

const VISTA = { PEDIDOS: "pedidos", BUSCAR: "buscar", LISTAS: "listas", FALTANTES: "faltantes" };
const VISTAS = [
    { valor: VISTA.PEDIDOS, texto: "Pedidos" },
    { valor: VISTA.BUSCAR, texto: "Buscar productos" },
    { valor: VISTA.LISTAS, texto: "Listas de precios" },
    { valor: VISTA.FALTANTES, texto: "Faltantes" },
];

const PROVEEDOR = PROVEEDORES_CON_CATALOGO[0]; // piloto
const CATALOGOS = PROVEEDOR.catalogos.map(({ id, marca }) => ({
    catalogoId: id,
    marca,
    proveedorId: PROVEEDOR.id,
}));

const PedidosProveedores = () => {
    const [vista, setVista] = useState(VISTA.PEDIDOS);
    const [parametros, setParametros] = useSearchParams(); // ?pedido=AAAA-NNNN: al recargar sigue abierto
    const [condiciones, setCondiciones] = useState(null); // proveedorId → condiciones; null = cargando
    const [enUso, setEnUso] = useState(null); // catalogoId → lista en uso; null = cargando
    const [cargados, setCargados] = useState(null); // catálogos con sus productos; null = cargando
    const [fallo, setFallo] = useState(false);
    const [revision, setRevision] = useState(null);

    useEffect(() => {
        const alFallar = (error) => {
            console.error("Error al cargar los catálogos:", error);
            setFallo(true);
        };
        return suscribirCatalogos(
            PROVEEDOR.id,
            (catalogos) => setEnUso(Object.fromEntries(catalogos.map(({ id, listaActiva }) => [id, listaActiva]))),
            alFallar
        );
    }, []);

    useEffect(
        () =>
            suscribirCondiciones(setCondiciones, (error) => {
                console.error("Error al cargar las condiciones comerciales:", error);
                notificarError("Error al cargar las condiciones comerciales 😕");
            }),
        []
    );

    useEffect(() => {
        if (!enUso) return;
        let vigente = true;
        Promise.all(
            CATALOGOS.filter(({ catalogoId }) => enUso[catalogoId]).map(async (catalogo) => ({
                ...catalogo,
                productos: await obtenerProductos(catalogo.catalogoId, enUso[catalogo.catalogoId]),
            }))
        ).then(
            (catalogos) => {
                if (!vigente) return;
                setCargados(catalogos);
                setFallo(false);
            },
            (error) => {
                if (!vigente) return;
                console.error("Error al cargar los productos:", error);
                setFallo(true);
            }
        );
        return () => {
            vigente = false;
        };
    }, [enUso]);

    const total = useMemo(() => (cargados ?? []).reduce((suma, { productos }) => suma + productos.length, 0), [cargados]);

    const renderBuscar = () => {
        if (fallo) {
            return (
                <EstadoVacio
                    icono={<CircleAlert size={22} />}
                    titulo="No se pudieron cargar las listas"
                    texto="Revisá la conexión y volvé a entrar."
                />
            );
        }
        if (!cargados) {
            return (
                <div className="loader-pantalla">
                    <Loader />
                </div>
            );
        }
        if (total === 0) {
            return (
                <EstadoVacio
                    icono={<FileUp size={22} />}
                    titulo="Falta cargar una lista de precios"
                    texto="Subí el PDF que manda el proveedor y vas a poder buscar."
                >
                    <button className="btn btn--primario" onClick={() => setVista(VISTA.LISTAS)}>
                        Ir a listas de precios
                    </button>
                </EstadoVacio>
            );
        }
        return <BuscadorProductos catalogos={cargados} proveedor={PROVEEDOR.nombre} />;
    };

    const renderListas = () => {
        if (revision) return <RevisionLista {...revision} onCerrar={() => setRevision(null)} />;
        if (!enUso) return renderBuscar(); // cargando o sin conexión
        return (
            <div className="catalogos">
                {CATALOGOS.map((catalogo) => (
                    <TarjetaCatalogo
                        key={catalogo.catalogoId}
                        catalogo={catalogo}
                        enUso={enUso[catalogo.catalogoId]}
                        condiciones={condiciones?.[PROVEEDOR.id]}
                        onLeida={setRevision}
                    />
                ))}
            </div>
        );
    };

    const ordenId = parametros.get("pedido");
    if (ordenId) {
        return (
            <div className="pagina">
                <PedidoAbierto
                    key={ordenId}
                    ordenId={ordenId}
                    catalogos={cargados}
                    condiciones={condiciones}
                    onVolver={() => {
                        setVista(VISTA.PEDIDOS);
                        setParametros({});
                    }}
                />
            </div>
        );
    }

    return (
        <div className="pagina">
            <CabeceraPagina
                titulo="Pedidos a proveedores"
                descripcion={`${PROVEEDOR.nombre}${total ? `: ${contar(total, "producto", "productos")} en las listas en uso` : ""}`}
            />

            <div className="segmentado secciones" role="group" aria-label="Sección">
                {VISTAS.map(({ valor, texto }) => (
                    <button
                        key={valor}
                        type="button"
                        aria-pressed={vista === valor}
                        className={`segmentado__opcion${vista === valor ? " segmentado__opcion--activa" : ""}`}
                        onClick={() => setVista(valor)}
                    >
                        {texto}
                    </button>
                ))}
            </div>

            {vista === VISTA.PEDIDOS && (
                <Ordenes condiciones={condiciones ?? {}} onAbrir={(id) => setParametros({ pedido: id })} />
            )}
            {vista === VISTA.BUSCAR && renderBuscar()}
            {vista === VISTA.LISTAS && renderListas()}
            {vista === VISTA.FALTANTES && <Faltantes catalogos={cargados} />}
        </div>
    );
};

export default PedidosProveedores;
