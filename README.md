# La Cochería · portal de gestión

Frontend Angular 21 + Tailwind CSS para [lacocheria_back](https://github.com/pablogarcia77/lacocheria_back). Contrato de interfaz en `openspec/changes/portal-operativo/`. Diseño sobrio inspirado en las referencias públicas [La Cochería](https://lacocheriasrljujuy.wixsite.com/website) y [Werchow](https://sepelios.werchow.com/), sin usar sus fotografías ni copiar sus marcas.

## Ejecutar

Requiere Node 22+ y npm. Primero iniciar el backend Java 25 en el puerto 8080 con `JWT_SECRET`, `APP_ADMIN_USERNAME` y `APP_ADMIN_PASSWORD` configurados (ver README del backend).

```bash
npm ci
npm start
```

Abrir `http://localhost:4200`. El servidor Angular redirige `/api` a `http://localhost:8080`, evitando CORS durante desarrollo. Si el backend usa otro puerto: `BACKEND_PROXY_TARGET=http://localhost:8081 npm start`.

## Docker

Con ambos repositorios en directorios hermanos, crear `.env` con las credenciales del administrador y la clave JWT en el backend; ejecutar `docker compose up -d --build` desde su raíz para desarrollo local con H2. La web queda en `http://localhost:8092/`, con nginx redirigiendo `/api` al backend interno. En el servidor Windows, usar también `compose.server.yaml` para PostgreSQL persistente; instrucciones y advertencias operativas en el README del backend.

## GitHub Actions

`.github/workflows/frontend.yml` instala npm 11.5.2, las dependencias con `npm ci` y compila en pull requests y en `main`. Tras una compilación exitosa en `main` (o una ejecución manual desde `main`), el runner autohospedado Windows construye el frontend con `compose.yaml` y `compose.server.yaml` del backend; si la pila aún no existe, inicia también PostgreSQL y backend. No ejecuta `down` ni elimina el volumen de PostgreSQL. Los checkouts de ambos repositorios se organizan como directorios hermanos.

En ambos repositorios, `DEPLOY_ENV_FILE` apunta al `.env` absoluto del servidor (`C:\apps\lacocheria\.env`), fuera de Git. El runner tiene etiquetas `self-hosted` y `Windows` y necesita acceder al motor Linux de Docker Desktop y a Docker Compose. Los despliegues usan un mutex de Windows para no solaparse y comprueban HTTP 200 en la web; los pull requests no ejecutan código en el servidor. `Dockerfile`, `nginx.conf`, `src/`, `scripts/` y los archivos Compose del backend deben estar publicados en `main`. Docker Desktop en Windows Server no tiene soporte oficial; el README del backend describe los límites de arranque, privilegios y copias de seguridad.

## URL del backend por entorno

`BACKEND_API_URL` define la URL base completa de la API, incluyendo `/api`. El script `scripts/config.mjs` la escribe en `public/config.js` antes de `npm start` o `npm run build`:

```bash
BACKEND_API_URL=https://api.ejemplo.com/api npm run build
```

Por defecto es `/api`: recomendado en producción con reverse proxy hacia el backend desde el mismo dominio. Para orígenes distintos, configurar en el backend `APP_CORS_ORIGINS=https://gestion.ejemplo.com`. El archivo `dist/lacocheria-front/browser/config.js` puede regenerarse al desplegar para cambiar la URL sin recompilar los bundles: `BACKEND_API_URL=... node scripts/config.mjs` y copiar `public/config.js` al `dist` servido. No incluir secretos en `BACKEND_API_URL`.

Para configurar la impresión de constancias internas: `RECEIPT_FORMAT=a4 npm run build`; sin esa variable se usa ticket de 80 mm. El formato se publica como `receiptFormat` en `config.js` y puede cambiarse al desplegar sin recompilar la aplicación. La impresión abre el diálogo del navegador; requiere una impresora configurada en el puesto.

## Funciones

- Login y sesión con token de seis horas; menú y formularios filtrados por rol. El servidor valida cada operación.
- Dashboard: hero compacto con accesos al alta de grupo (Administrador/Vendedor) y caja; indicadores navegables de familias registradas, planes activos, usuarios habilitados (solo Administrador) y grupos sin elección funeraria. Actividad alterna grupos registrados y atención pendiente por elección no cargada; cada fila muestra plan e integrantes y abre la ficha del grupo o su caja. Accesos rápidos priorizan caja, padrón, planes y gestión de usuarios según rol. El backend no ofrece totales globales de cobranza ni mora, por lo que el tablero no calcula ni presenta esas métricas.
  La navegación lateral utiliza íconos de trazo fino en lugar de números; el resumen usa la misma iconografía en sus KPIs y accesos rápidos, con un acento ámbar suave para los grupos sin elección funeraria. Los íconos decorativos se renderizan mediante `src/app/shared/icon.component.ts`; las etiquetas textuales y los permisos se mantienen.
- Planes: catálogo de activos y archivados con búsqueda por nombre o código, KPIs de grupos registrados vinculados/beneficios/adherente, grilla de prestaciones e historial de tarifas con variación de cuota; altas, edición, archivo lógico confirmado con conteo de grupos, parcela y cremación incluidas como alternativas para elegir por el titular. La nueva tarifa puede registrarse cualquier día; la vigencia debe empezar el día 1 y separarse al menos seis meses de otras vigencias. Todos los importes mostrados usan ARS.
- Usuarios y roles: sólo el Administrador ve KPIs de cuentas activas, administradores, operadores/caja y suspendidas; busca por usuario y filtra por rol y estado. La pestaña «Roles y permisos» compara las funciones efectivamente autorizadas. Las cuentas muestran iniciales, rol y estado; nombre personal y último acceso se omiten porque la API no los registra. Altas, edición y restablecimiento de clave usan un diálogo con resumen de permisos; tras el alta se puede copiar la contraseña temporal antes de cerrar el diálogo, momento en que se descarta. La interfaz no ofrece baja irreversible: suspender/reactivar requiere confirmación, y cuenta propia y último administrador activo están protegidos también por el servidor.
- Grupos familiares: padrón con KPIs de familias, integrantes y elecciones funerarias pendientes (sin atribuir estado activo propio ni deuda global), búsqueda por DNI/nombre de cualquier integrante o número de grupo y filtro por plan, incluidos los archivados. El detalle muestra todos los integrantes, edades al día de consulta, vínculos, contactos, plan y elección de parcela o cremación; los grupos anteriores sin elección se muestran como pendientes. Administrador y Vendedor pueden dar de alta o editar. El menú de eliminación definitiva confirma qué integrantes se perderán, verifica cuotas y bloquea la baja si existen; no hay archivo lógico de familias.
  En las sugerencias, el nombre y apellido del titular aparecen en negrita; el número de grupo y la cantidad de integrantes, en letra más pequeña. Enter abre el primer grupo coincidente.
  En pantallas angostas, listado y detalle conservan márgenes interiores; sus tablas se desplazan horizontalmente para evitar comprimir las columnas y el formulario mantiene espacio alrededor de los campos.
- Histórico SEPELIO: en la misma página de grupos familiares, el panel de consulta busca certificados por nombre del titular o de cualquier integrante a partir de dos caracteres (hasta 50 resultados; admite tildes indistintamente). El detalle conserva número de certificado, estado histórico, plan original, integrantes y DNI aunque se repita entre personas. Aparece separado del padrón operativo: no modifica familias actuales ni permite editar, cobrar cuotas o inferir vigencias a partir de los registros antiguos. Requiere haber importado los archivos originales y creado `sepelio_staging.name_index` según el README del backend.
- Cuotas y pagos: caja presencial accesible también desde cada grupo mediante `/cuotas?familyId=<id>` con esa familia preseleccionada; sin parámetro conserva la búsqueda por grupo/DNI/apellido. Cuota abierta más antigua preseleccionada, deuda y vencimientos de cuotas registradas, pagos manuales incluso atrasados, saldos e historial de ajustes. Método informativo (efectivo, transferencia, débito o crédito), vuelto en efectivo, referencia obligatoria en medios no efectivos, constancia interna imprimible y reimpresión desde historial. Las cuotas pagadas conservan su importe; si una rebaja de una cuota abierta deja cobros anteriores por encima del nuevo importe, se muestran los recibos originales y el excedente histórico sin crear saldo pendiente. No existe anulación, procesamiento bancario ni regla de suspensión/carencia en el backend; la pantalla no los simula.
  Las sugerencias de búsqueda mantienen ese formato: titular en negrita y número de grupo/cantidad de integrantes en letra más pequeña.

No hay endpoints globales de cuotas ni reportes de recaudación agregados en el backend; el portal consulta cuotas por grupo familiar.

El backend no registra un estado activo individual por grupo: el KPI «Grupos familiares activos» representa los grupos registrados vinculados al plan mientras éste esté activo. El aviso de archivo cuenta todos los grupos vinculados. El catálogo archivado usa el filtro opcional `GET /api/plans?active=false`; el listado sin parámetro sigue incluyendo sólo activos.
