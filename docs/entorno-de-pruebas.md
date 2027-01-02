# Entorno de pruebas

| Entorno | Dónde corre | Base de datos | Indicador |
| --- | --- | --- | --- |
| **Desarrollo** | `npm run pruebas`, en la computadora | Emuladores locales, datos ficticios | DESARROLLO |
| **Pruebas** | Preview de Vercel (cualquier rama que no sea `main`) | Proyecto de Firebase `dh-ferreteria-pruebas` | PRUEBAS |
| **Producción** | `main` | Proyecto real | ninguno |

## Desarrollo local

Requiere Node 20 o posterior y Java 11 o posterior. No hace falta cuenta de Firebase ni archivo `.env`.

```bash
npm install
npm run pruebas
```

Abre la app en http://localhost:3000 y el panel de los emuladores en http://127.0.0.1:4000.
Usuario ficticio: `prueba@ferreteria.test`, contraseña `solo-emulador` (existe solo en el emulador).

Los datos se crean de cero en cada arranque y se pierden al cerrar. Incluyen un retiro que espera firma y
pedidos de Trazabilidad en cada estado.
El QR local solo abre en la misma computadora; para probarlo con un celular se usa el entorno de Pruebas.

Comprobaciones automáticas:

```bash
npm run pruebas:verificar      # login, persistencia y permisos ficticios
npm test -- --watchAll=false   # reglas de aislamiento
```

## Cómo se evita tocar la base real

1. **Desarrollo ignora las credenciales.** Aunque el `.env` tenga las reales, `npm start` usa el proyecto
   `demo-ferreteria-db`, que solo existe en los emuladores.
2. **Pruebas exige una base de pruebas.** El ID del proyecto tiene que terminar en `-pruebas` (se acepta el
   sufijo que agrega Firebase). Si no, la app muestra un aviso y se detiene antes de iniciar Firebase
   (`src/config/entorno.js`).
3. **Vercel no arma una Preview mal configurada.** `scripts/verificarEntorno.js` detiene la compilación.
   También la detiene si producción apunta a la base de pruebas.
4. **El QR sigue al entorno.** Solo en producción apunta a la app real; en el resto apunta a esa misma versión.
5. **Los scripts de `scripts/pruebas/` solo aceptan emuladores locales.**

> `scripts/seedCuentasCorrientes.js` y `scripts/seedProveedores.js` **escriben en la base real** si existe
> `serviceAccountKey.json`. No usarlos para pruebas.

## Configurar Pruebas en la nube

Ya está configurado con el proyecto `dh-ferreteria-pruebas`. Pasos, por si hay que rehacerlo:

Firebase, con un proyecto nuevo en el plan gratuito Spark:

1. Crear un proyecto cuyo ID termine en `-pruebas`, sin Google Analytics.
2. Activar Authentication con correo y contraseña, desactivar el registro de usuarios y crear un usuario de prueba.
3. Crear Firestore en modo producción y publicar una copia de las reglas reales, que se guardan fuera del repositorio.
4. Registrar una app web y copiar su configuración.

Vercel → proyecto → Settings → Environment Variables:

| Variable | Production | Preview | Development |
| --- | --- | --- | --- |
| `REACT_APP_FIREBASE_*` reales | sí | **no** | **no** |
| `REACT_APP_FIREBASE_*` de pruebas | **no** | sí | sí |
| `REACT_APP_ENTORNO` = `pruebas` | **no** | sí | sí |

Dejar activada la opción que expone las variables de sistema de Vercel. Un cambio de variables vale recién en el
próximo despliegue.

## Reglas de seguridad

`firebase/pruebas.rules` contiene reglas **ficticias** que solo usan los emuladores. No publicarlas en Firebase.

Las reglas reales no están en el repositorio. La versión vigente está en Firebase Console → Firestore → Reglas; si se
guarda una copia en la computadora, va en `firebase/privado/`, que Git ignora.

## Qué no se sube al repositorio

El repositorio es público: nada de listas de precios, catálogos, pedidos, costos, descuentos, datos de clientes,
credenciales, claves ni reglas reales de Firebase. Las muestras son siempre inventadas.
