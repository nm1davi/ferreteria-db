import { useState } from "react";
import { CircleAlert, FileUp } from "lucide-react";
import CabeceraPagina from "../common/CabeceraPagina";
import EstadoVacio from "../common/EstadoVacio";
import Loader from "../common/Loader";
import BuscadorProductos from "./BuscadorProductos";
import CargarArchivo from "./CargarArchivo";
import Faltantes from "./Faltantes";
import FormularioCondiciones from "./FormularioCondiciones";
import ImportarLista from "./ImportarLista";
import Ordenes from "./Ordenes";
import RevisionLista from "./RevisionLista";
import TarjetaCatalogo from "./TarjetaCatalogo";
import { ARCHIVOS_DE_TABLA } from "../../constants/catalogos";
import { CONDICIONES_INICIALES } from "../../constants/ordenes";
import { leerTablas } from "../../services/lectorTablasService";
import { contar } from "../../utils/preciosLista";
import { useCatalogos } from "../../utils/useCatalogos";

const SECCION = {
    PEDIDOS: "pedidos",
    FALTANTES: "faltantes",
    BUSCAR: "buscar",
    LISTAS: "listas",
    CONDICIONES: "condiciones",
};
const SECCIONES = [
    { valor: SECCION.PEDIDOS, texto: "Pedidos" },
    { valor: SECCION.FALTANTES, texto: "Faltantes" },
    { valor: SECCION.BUSCAR, texto: "Buscar productos" },
    { valor: SECCION.LISTAS, texto: "Listas de precios" },
    { valor: SECCION.CONDICIONES, texto: "Condiciones" },
];

const Cargando = () => (
    <div className="loader-pantalla">
        <Loader />
    </div>
);

/** Espacio de trabajo de un proveedor. `condiciones`: las suyas; undefined si no tiene, null mientras cargan. */
const FichaProveedor = ({ proveedor, condiciones, seccion, onSeccion, onAbrirPedido }) => {
    const { catalogos, enUso, cargados, fallo } = useCatalogos(proveedor.id);
    const [importacion, setImportacion] = useState(null); // tabla leída, falta indicar sus columnas
    const [revision, setRevision] = useState(null); // lista leída, sin guardar

    const actual = SECCIONES.some(({ valor }) => valor === seccion) ? seccion : SECCION.PEDIDOS;
    const total = (cargados ?? []).reduce((suma, { productos }) => suma + productos.length, 0);

    const sinConexion = (
        <EstadoVacio
            icono={<CircleAlert size={22} />}
            titulo="No se pudieron cargar las listas"
            texto="Revisá la conexión y volvé a entrar."
        />
    );

    const renderBuscar = () => {
        if (fallo) return sinConexion;
        if (!cargados) return <Cargando />;
        if (total === 0) {
            return (
                <EstadoVacio
                    icono={<FileUp size={22} />}
                    titulo="Falta cargar una lista de precios"
                    texto="Subí el Excel o PDF que manda el proveedor y vas a poder buscar."
                >
                    <button className="btn btn--primario" onClick={() => onSeccion(SECCION.LISTAS)}>
                        Ir a listas de precios
                    </button>
                </EstadoVacio>
            );
        }
        return <BuscadorProductos catalogos={cargados} proveedor={proveedor.nombre} />;
    };

    const renderListas = () => {
        if (importacion) {
            const { hojas, archivo, catalogo, ...resto } = importacion;
            return (
                <ImportarLista
                    catalogo={catalogo}
                    hojas={hojas}
                    archivo={archivo}
                    condiciones={condiciones}
                    existentes={catalogos}
                    onListo={(lista) => {
                        setRevision({ archivo, ...resto, ...lista });
                        setImportacion(null);
                    }}
                    onCerrar={() => setImportacion(null)}
                />
            );
        }
        if (revision) return <RevisionLista {...revision} onCerrar={() => setRevision(null)} />;
        if (!enUso) return fallo ? sinConexion : <Cargando />;
        return (
            <div className="catalogos">
                {catalogos.map((catalogo) => (
                    <TarjetaCatalogo
                        key={catalogo.catalogoId}
                        catalogo={catalogo}
                        enUso={enUso[catalogo.catalogoId]}
                        condiciones={condiciones}
                        onLeida={setRevision}
                        onTabla={setImportacion}
                    />
                ))}
                <section className="panel">
                    <div className="panel__cabecera">
                        <h2 className="panel__titulo">{catalogos.length ? "Agregar otro catálogo" : "Agregar una lista"}</h2>
                    </div>
                    <div className="panel__cuerpo tarjeta-catalogo">
                        <p className="familia__origen">
                            Excel, CSV o PDF. Antes de guardar vas a ver cómo se leyó y a indicar qué es cada columna.
                        </p>
                        <CargarArchivo
                            aceptar={ARCHIVOS_DE_TABLA}
                            primario={!catalogos.length}
                            alElegir={async (archivo, avanzar) =>
                                setImportacion({
                                    catalogo: { proveedorId: proveedor.id, proveedorNombre: proveedor.nombre, marca: "" },
                                    hojas: await leerTablas(archivo, avanzar),
                                    archivo: archivo.name,
                                    anteriores: [],
                                    listas: [],
                                })
                            }
                            errorGenerico="No se pudo leer el archivo 😕"
                        >
                            Elegir archivo
                        </CargarArchivo>
                    </div>
                </section>
            </div>
        );
    };

    const renderCondiciones = () =>
        condiciones === null ? (
            <Cargando />
        ) : (
            <section className="panel ficha__condiciones">
                <FormularioCondiciones proveedor={proveedor} condiciones={condiciones ?? CONDICIONES_INICIALES} />
            </section>
        );

    return (
        <>
            <CabeceraPagina
                titulo={proveedor.nombre}
                descripcion={total ? `${contar(total, "producto", "productos")} en las listas en uso` : undefined}
                volverA="/pedidos-proveedores"
                volverTexto="Proveedores"
                extra={proveedor.oculto && <span className="chip">Oculto</span>}
            />

            <div className="segmentado secciones" role="group" aria-label="Sección">
                {SECCIONES.map(({ valor, texto }) => (
                    <button
                        key={valor}
                        type="button"
                        aria-pressed={actual === valor}
                        className={`segmentado__opcion${actual === valor ? " segmentado__opcion--activa" : ""}`}
                        onClick={() => onSeccion(valor)}
                    >
                        {texto}
                    </button>
                ))}
            </div>

            {actual === SECCION.PEDIDOS && <Ordenes proveedor={proveedor} onAbrir={onAbrirPedido} />}
            {actual === SECCION.FALTANTES && <Faltantes proveedor={proveedor} catalogos={cargados} />}
            {actual === SECCION.BUSCAR && renderBuscar()}
            {actual === SECCION.LISTAS && renderListas()}
            {actual === SECCION.CONDICIONES && renderCondiciones()}
        </>
    );
};

export default FichaProveedor;
