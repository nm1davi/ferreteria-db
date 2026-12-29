/** "  Ferretería   NORTE" → "ferreteria norte": para buscar y comparar nombres */
export const claveDeNombre = (texto) =>
    texto
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
