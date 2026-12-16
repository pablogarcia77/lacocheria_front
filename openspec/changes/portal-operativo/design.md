# Design

## Context

API existente Spring Boot: `/api/auth/login`, `/api/users`, `/api/plans`, `/api/families`, `/api/installments`. Roles se obtienen del token firmado, nunca de valores ingresados en formularios.

## Decisions

- Angular 21 standalone con router y HttpClient; Tailwind v4. Dashboard administrativo, no clon público: identidad sobria con negro carbón, marfil, acentos salvia y dorado inspirados en La Cochería y Werchow, sin reutilizar fotos ni marcas ajenas.
- URL base mediante `BACKEND_API_URL`, inyectada en `config.js` al iniciar/compilar; por defecto `/api`. Proxy de desarrollo a `BACKEND_PROXY_TARGET` (por defecto `http://localhost:8080`), o reverse proxy equivalente en producción. Sin secretos en navegador.
- Token temporal en sessionStorage; interceptor lo adjunta, guard protege rutas y las opciones sensibles se ocultan por rol. El backend sigue siendo fuente de autorización.
- Formularios con errores HTTP visibles; al guardar se refresca el recurso desde el backend. Importes y fechas se presentan en español argentino, manteniendo formato ISO al enviar.

## Risks / Trade-offs

- Si la URL base usa otro origen, el backend debe autorizarlo mediante CORS; el despliegue recomendado enruta `/api` por el mismo origen.
- Dashboard resume datos consultados del backend; no se inventan indicadores de facturación global porque la API sólo lista cuotas por familia.
