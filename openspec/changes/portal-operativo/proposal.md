# Proposal

## Why

El backend de La Cochería ya administra usuarios, planes, familias y cobranzas, pero no tiene una interfaz para el personal. Se necesita una aplicación operativa accesible y consistente con la identidad visual funeraria local, sin sustituir el sitio público.

## What Changes

- Crear frontend Angular 21 con Tailwind, login y dashboard adaptado a escritorio y móvil.
- Gestionar usuarios, planes, beneficios, tarifas, grupos familiares, cuotas y pagos manuales con los permisos actuales del backend.
- Configurar URL base de API mediante variable de entorno y conectar todos los formularios a endpoints reales.
- Documentar comportamiento y decisiones en OpenSpec.

## Capabilities

### New Capabilities
- `acceso-y-navegacion`: ingreso, expiración de sesión, permisos y configuración de API.
- `gestion-operativa`: operaciones de planes, usuarios, grupos, cuotas e historial de pagos.

### Modified Capabilities

Ninguna.

## Impact

Nuevo repositorio `lacocheria_front`, Angular 21/Tailwind, consumo de `lacocheria_back` mediante `/api` o URL configurable. Sin cambios funcionales en API backend.
