import { entorno } from "../config/entorno";

// ==============================
// Firestore
// ==============================
export const COLECCION_CLIENTES = "CLIENTES";
export const COLECCION_CUENTAS_CORRIENTES = "CUENTAS-CORRIENTES";
export const SUBCOLECCION_RETIROS = "retiros";

// Nombres de los campos tal como están guardados en la colección CLIENTES
export const CAMPO_CLIENTE = Object.freeze({
    RAZON_SOCIAL: "Razon Social",
    CUIT: "Cuit",
    TELEFONO: "Telefono",
    MAIL: "Mail",
});

export const PREFIJO_ID_CLIENTE = "Cliente";
export const PREFIJO_ID_RETIRO = "RETIRO-";

// ==============================
// Retiros de material
// ==============================
export const ESTADO_RETIRO = Object.freeze({
    ABIERTO: "abierto",
    ESPERANDO_FIRMA: "esperando-firma",
    A_FACTURAR: "a-facturar",
    FACTURADO: "facturado",
    CERRADO: "cerrado",
});

export const IVA = 0.21;

// Recargos aplicables al precio de lista
export const INDICES_PRECIO = [0, 0.1, 0.15, 0.2];

// El QR de firma apunta a producción; en las versiones de prueba, a esa misma versión
export const URL_APP_PRODUCCION = entorno.urlApp;

// ==============================
// WhatsApp
// ==============================
export const WHATSAPP_PREFIJO_MENSAJE = "549";
export const WHATSAPP_PREFIJO_CLIENTE = "54";
export const WHATSAPP_TEXTO_MENSAJE = "*Hola, me comunico de DH Ferretería Industrial*";
export const WHATSAPP_TEXTO_FACTURA = "%2AHola!%20Te%20enviamos%20la%20factura%20de%20tu%20compra.%2A";

// ==============================
// UI
// ==============================
export const DEMORA_REDIRECCION_MS = 1500;
export const DURACION_MENSAJE_COPIADO_MS = 1500;
