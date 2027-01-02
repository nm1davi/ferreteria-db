# DB Ferretería

Sistema de gestión interna de **DH Ferretería Industrial**: clientes, cuentas corrientes con retiros de materiales firmados desde el celular, comprobantes en PDF y facturación.

[![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)](https://react.dev)
[![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-ffca28?logo=firebase&logoColor=black)](https://firebase.google.com)
[![Vercel](https://img.shields.io/badge/Deploy-Vercel-000?logo=vercel)](https://ferreteria-db.vercel.app)

![Inicio](docs/capturas/02-inicio.png)

## Módulos

| Módulo | Qué resuelve |
| --- | --- |
| **Inicio** | Resumen del día: retiros firmados pendientes de facturar, empresas y accesos rápidos. |
| **Clientes** | Alta, edición y baja; búsqueda por razón social o CUIT; copiar datos y abrir WhatsApp. |
| **Cuentas corrientes** | Empresas con contador de retiros a facturar actualizado en tiempo real. |
| **Retiros de materiales** | Cabecera, carga de materiales con índice sobre precio de lista, firma por QR y estados. |
| **Firma desde el celular** | Pantalla pública (sin login) donde quien retira revisa los materiales y firma. |
| **Facturas PDF** | Une la factura de ARCA con los PDFs de retiros firmados en un solo archivo, con logo. |
| **WhatsApp** | Abre un chat con cualquier número con el mensaje de la empresa. |

## Flujo de un retiro

1. **Cabecera**: quien retira, destino, orden de compra e índice de precio.
2. **Materiales**: cantidad, descripción y precio de lista; el sistema calcula unitarios y totales.
3. **Firma del cliente**: se genera un QR; quien retira lo escanea, revisa y firma en su celular. El detalle se actualiza solo al recibir la firma.
4. **Facturación**: el retiro queda *a facturar* (suma al contador de la empresa) y se pasa a *facturado* al emitir la factura. El comprobante PDF se descarga en cualquier momento.

## Capturas

> Las capturas usan datos ficticios.

| Detalle del retiro | QR para firmar |
| --- | --- |
| ![Detalle de retiro](docs/capturas/07-detalle-de-retiro.png) | ![QR](docs/capturas/08-qr-para-firmar.png) |
| **Clientes** | **Cuentas corrientes** |
| ![Clientes](docs/capturas/03-clientes.png) | ![Cuentas corrientes](docs/capturas/05-cuentas-corrientes.png) |
| **Comprobante PDF** | **Firma desde el celular** |
| <img src="docs/capturas/14-pdf-del-retiro.png" alt="PDF del retiro" width="420"> | <img src="docs/capturas/12-firma-desde-el-celular.png" alt="Firma en el celular" width="260"> |

Todas las pantallas están en [`docs/capturas`](docs/capturas).

## Stack

- **React 19** + React Router 7 (Create React App), CSS propio con tokens de diseño y `lucide-react`.
- **Firebase**: Authentication y Cloud Firestore (lecturas en tiempo real, transacciones y batches para los contadores).
- **PDF**: jsPDF + autotable (comprobante de retiro), pdf-lib + pdf.js (factura final). Se cargan bajo demanda.
- **Firma y QR**: signature_pad y qrcode.react.
- **Deploy**: Vercel, con despliegue automático desde `main`.

## Estructura

```
src/
├── pages/          una pantalla por ruta (clientes, cuentasCorrientes, facturas, WhatsApp)
├── components/     layout (menú lateral), common (UI reutilizable) y componentes por módulo
├── services/       acceso a Firestore y generación de PDFs (las pantallas no tocan Firestore directo)
├── config/         detección y aislamiento del entorno (desarrollo, pruebas, producción)
├── constants/      colecciones, estados de retiro, IVA, índices
├── utils/          formato de moneda y fechas, archivos, notificaciones
├── styles/         tokens, base, componentes, layout y pantallas
└── assets/pdf/     fuentes y logos embebidos para los PDFs
scripts/            carga inicial de empresas (firebase-admin) y entorno de pruebas
firebase/           reglas ficticias para los emuladores
```

## Correr en local

```bash
npm install
npm run pruebas        # http://localhost:3000, con emuladores y datos ficticios
```

En local la app nunca usa la base real. Requisitos, usuario ficticio y configuración de Vercel: [`docs/entorno-de-pruebas.md`](docs/entorno-de-pruebas.md).

Carga inicial de empresas (**escribe en la base real**; requiere `serviceAccountKey.json` en la raíz, nunca se sube al repo):

```bash
npm run seed:cuentas-corrientes
```

## Deploy

Cada push a `main` despliega en Vercel. Las variables `REACT_APP_FIREBASE_*` se configuran en el proyecto de Vercel, separadas para Production y Preview. Una Preview sin base de pruebas no se compila.
