# La Cochería · portal de gestión

Frontend Angular 21 + Tailwind CSS para [lacocheria_back](https://github.com/pablogarcia77/lacocheria_back). Contrato de interfaz en `openspec/changes/portal-operativo/`. Diseño sobrio inspirado en las referencias públicas [La Cochería](https://lacocheriasrljujuy.wixsite.com/website) y [Werchow](https://sepelios.werchow.com/), sin usar sus fotografías ni copiar sus marcas.

## Ejecutar

Requiere Node 22+ y npm. Primero iniciar el backend Java 25 en el puerto 8080 con `JWT_SECRET`, `APP_ADMIN_USERNAME` y `APP_ADMIN_PASSWORD` configurados (ver README del backend).

```bash
npm ci
npm start
```

Abrir `http://localhost:4200`. El servidor Angular redirige `/api` a `http://localhost:8080`, evitando CORS durante desarrollo. Si el backend usa otro puerto: `BACKEND_PROXY_TARGET=http://localhost:8081 npm start`.

## URL del backend por entorno

`BACKEND_API_URL` define la URL base completa de la API, incluyendo `/api`. El script `scripts/config.mjs` la escribe en `public/config.js` antes de `npm start` o `npm run build`:

```bash
BACKEND_API_URL=https://api.ejemplo.com/api npm run build
```

Por defecto es `/api`: recomendado en producción con reverse proxy hacia el backend desde el mismo dominio. Para orígenes distintos, configurar en el backend `APP_CORS_ORIGINS=https://gestion.ejemplo.com`. El archivo `dist/lacocheria-front/browser/config.js` puede regenerarse al desplegar para cambiar la URL sin recompilar los bundles: `BACKEND_API_URL=... node scripts/config.mjs` y copiar `public/config.js` al `dist` servido. No incluir secretos en `BACKEND_API_URL`.

## Funciones

- Login y sesión con token de seis horas; menú y formularios filtrados por rol. El servidor valida cada operación.
- Dashboard con totales reales de planes activos, familias y usuarios autorizados.
- Planes: altas, edición, archivo lógico, beneficios, parcela/cremación, tarifa inicial y ajustes semestrales históricos; la nueva tarifa puede cargarse cualquier día con vigencia desde el día 1.
- Usuarios: cuatro roles, altas, edición/cambio de contraseña y bajas (sólo Administrador).
- Grupos familiares: titular, cónyuge, hijos y adherentes, datos completos y fecha de nacimiento; plan compartible.
- Cuotas: generación por grupo y mes, pagos manuales incluso atrasados, saldos e historial de ajustes. Las cuotas pagadas conservan su importe; si una rebaja de una cuota abierta deja cobros anteriores por encima del nuevo importe, se muestran los recibos originales y el excedente histórico sin crear saldo pendiente.

No hay endpoints globales de cuotas ni reportes de recaudación agregados en el backend; el portal consulta cuotas por grupo familiar.
