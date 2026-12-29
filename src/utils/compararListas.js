/**
 * Diferencias entre la lista en uso y una nueva, por código.
 * `variacion` es el porcentaje del cambio de precio; `cambios` va del mayor aumento a la mayor baja.
 */
export function compararListas(anterior, nueva) {
    const previos = new Map(anterior.map((producto) => [producto.codigo, producto]));
    const codigosNuevos = new Set(nueva.map(({ codigo }) => codigo));
    const enComun = nueva.filter(({ codigo }) => previos.has(codigo));

    const cambios = enComun
        .map((producto) => ({ ...producto, precioAnterior: previos.get(producto.codigo).precio }))
        .filter(({ precio, precioAnterior }) => precio && precioAnterior && precio !== precioAnterior)
        .map((producto) => ({ ...producto, variacion: (producto.precio / producto.precioAnterior - 1) * 100 }))
        .sort((a, b) => b.variacion - a.variacion);

    return {
        cambios,
        aumentos: cambios.filter(({ variacion }) => variacion > 0).length,
        bajas: cambios.filter(({ variacion }) => variacion < 0).length,
        agregados: nueva.length - enComun.length,
        quitados: anterior.filter(({ codigo }) => !codigosNuevos.has(codigo)).length,
        // Con pocos códigos en común, lo más probable es que el archivo sea de otra marca
        pareceOtraMarca: anterior.length > 0 && enComun.length < Math.min(anterior.length, nueva.length) * 0.3,
    };
}
