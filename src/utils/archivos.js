export const esArchivoPdf = (archivo) =>
    archivo.type === "application/pdf" || archivo.name.toLowerCase().endsWith(".pdf");

/** Identificador simple para evitar duplicados (nombre + tamaño) */
export const claveArchivo = (archivo) => `${archivo.name}-${archivo.size}`;

/** Limpia un <input type="file"> para poder volver a elegir el mismo archivo */
export const limpiarInputArchivo = (inputRef) => {
    if (inputRef.current) inputRef.current.value = "";
};

export const descargarBlob = (blob, nombreArchivo) => {
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = nombreArchivo;
    enlace.click();
    URL.revokeObjectURL(url);
};
