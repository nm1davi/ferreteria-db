import { toast } from "react-toastify";

// Los colores de los toasts salen del tema oscuro (ver styles/componentes.css)
export const notificarExito = (mensaje) => toast.success(mensaje);

export const notificarError = (mensaje) => toast.error(mensaje);
