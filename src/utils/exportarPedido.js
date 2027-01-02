import { textoPrecioPor, textoUnidad } from "./compra";
import { formatearFechaIso } from "./diasHabiles";
import { fechaIsoDeOrden } from "./ordenes";
import { textoPrecio } from "./preciosLista";
import { textoCantidad } from "./valorizacion";

/**
 * Lo que sale en los archivos, en el orden en que se fue cargando. Descuento, totales, presupuesto
 * y observaciones son internos: nunca salen. El precio de lista, solo con `conPrecios`.
 */
export function prepararPedido(orden, { contacto, conPrecios }) {
    return {
        proveedor: orden.proveedorNombre,
        fecha: fechaIsoDeOrden(orden),
        despacho: orden.despacho || "Sin indicar",
        contacto,
        conPrecios,
        items: [...orden.lineas].reverse().map((linea) => {
            const { cantidad, familia, descripcion, codigo, precio, compra } = linea;
            const unidad = textoUnidad(linea);
            const precioPor = conPrecios && precio !== null ? textoPrecioPor(compra) : "";
            return {
                cantidad: `${textoCantidad(cantidad)}${unidad ? ` ${unidad}` : ""}`,
                cantidadNumero: cantidad,
                unidad,
                detalle: familia || descripcion,
                medida: familia ? descripcion : "",
                codigo: codigo ?? "",
                precio: conPrecios && precio !== null ? `${textoPrecio(precio)}${precioPor && ` / ${precioPor}`}` : "",
                precioPor,
                precioNumero: conPrecios && precio !== null ? precio / 100 : null,
            };
        }),
    };
}

/** "Pedido-MERCAR-2026-12-29.pdf" */
export const nombreDeArchivo = ({ proveedor, fecha }, extension) =>
    `Pedido-${proveedor
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9]+/g, "-")
        .replace(/^-|-$/g, "")}-${fecha}.${extension}`;

export const mensajeDeEnvio = ({ fecha, despacho }) =>
    `Hola, les paso el pedido de DH Ferretería Industrial del ${formatearFechaIso(fecha)}. Despacho: ${despacho}.`;

/** El pedido completo como texto, para pegar en un mensaje */
export const pedidoComoTexto = ({ fecha, despacho, items }) =>
    [
        "Pedido DH Ferretería Industrial",
        `Fecha: ${formatearFechaIso(fecha)}`,
        `Despacha por: ${despacho}`,
        "",
        ...items.map(({ cantidad, codigo, detalle, medida }) =>
            `${cantidad} x ${[codigo, detalle, medida].filter(Boolean).join(" ")}`
        ),
    ].join("\n");
