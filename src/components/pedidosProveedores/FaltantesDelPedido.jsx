import { useMemo, useState } from "react";
import { CircleCheck, Search } from "lucide-react";
import EstadoVacio from "../common/EstadoVacio";
import BuscadorAgregar from "./BuscadorAgregar";
import FormularioLinea from "./FormularioLinea";
import NombreFaltante from "./NombreFaltante";
import { incorporarFaltante, mensajeDeError } from "../../services/ordenesService";
import { nombreUsuario, textoMomento } from "../../utils/faltantes";
import { separarCantidad } from "../../utils/valorizacion";
import { notificarError } from "../../utils/notificaciones";

/** Faltantes del proveedor que todavía no están en un pedido. Se revisan de a uno antes de sumarlos. */
const FaltantesDelPedido = ({ orden, faltantes, indice, recordadaDe }) => {
    const [elegidoId, setElegidoId] = useState(null);
    const [vinculado, setVinculado] = useState(null); // producto del catálogo elegido para uno anotado a mano
    const [buscando, setBuscando] = useState(false);

    const precios = useMemo(() => {
        const mapa = new Map();
        indice.forEach(({ catalogoId, productos }) =>
            productos.forEach(({ codigo, precio }) => mapa.set(`${catalogoId}|${codigo}`, precio))
        );
        return mapa;
    }, [indice]);

    const elegir = (id) => {
        setElegidoId(id);
        setVinculado(null);
        setBuscando(false);
    };

    const elegido = faltantes.find(({ id }) => id === elegidoId);
    if (elegido) {
        const producto = vinculado ?? {
            ...elegido,
            precio: precios.get(`${elegido.catalogoId}|${elegido.codigo}`) ?? null,
        };

        if (buscando) {
            return (
                <>
                    <p className="familia__origen">Elegí el producto que corresponde a “{elegido.descripcion}”.</p>
                    <BuscadorAgregar
                        indice={indice}
                        inicial={elegido.descripcion}
                        onElegir={(elegidoDelCatalogo) => {
                            setVinculado(elegidoDelCatalogo);
                            setBuscando(false);
                        }}
                    />
                    <button type="button" className="btn btn--secundario" onClick={() => setBuscando(false)}>
                        Volver
                    </button>
                </>
            );
        }

        const incorporar = async ({ descripcion, ...datos }) => {
            try {
                await incorporarFaltante(orden, elegido, { ...producto, ...(descripcion && { descripcion }) }, datos);
                elegir(null);
            } catch (error) {
                console.error("Error al incorporar el faltante:", error);
                notificarError(mensajeDeError(error, "No se pudo incorporar. Revisá la conexión 😕"));
            }
        };

        return (
            <FormularioLinea
                key={producto.codigo ?? "a-mano"}
                producto={producto}
                precioLista={producto.precio}
                inicial={{ ...separarCantidad(elegido.cantidad), observaciones: elegido.observaciones }}
                recordada={recordadaDe(producto)}
                textoGuardar="Incorporar"
                onGuardar={incorporar}
                onCancelar={() => elegir(null)}
            >
                {elegido.cantidad && <p className="familia__origen">Cantidad anotada: {elegido.cantidad}</p>}
                {!elegido.codigo && indice.length > 0 && (
                    <button
                        type="button"
                        className="btn btn--secundario anotar__manual"
                        onClick={() => setBuscando(true)}
                    >
                        <Search size={17} />
                        {vinculado ? "Elegir otro del catálogo" : "Buscarlo en el catálogo"}
                    </button>
                )}
            </FormularioLinea>
        );
    }

    if (!faltantes.length) {
        return <EstadoVacio icono={<CircleCheck size={22} />} titulo="No quedan faltantes para incorporar" />;
    }

    return (
        <ul className="faltantes">
            {faltantes.map((faltante) => (
                <li className="faltante" key={faltante.id}>
                    <div className="faltante__datos">
                        <NombreFaltante {...faltante} />
                        {faltante.cantidad && <p>Cantidad: {faltante.cantidad}</p>}
                        {faltante.observaciones && <p>{faltante.observaciones}</p>}
                        <small>
                            {textoMomento(faltante.fechaCreacion)}, {nombreUsuario(faltante.creadoPor)}
                        </small>
                    </div>
                    <button type="button" className="btn btn--secundario" onClick={() => elegir(faltante.id)}>
                        Agregar
                    </button>
                </li>
            ))}
        </ul>
    );
};

export default FaltantesDelPedido;
