# Spec Delta

## Purpose

Permitir al personal de La Cochería acceder a las herramientas operativas con autenticación, navegación clara y restricciones por rol.

## ADDED Requirements

### Requirement: Login y vigencia de sesión
La aplicación SHALL autenticar usuario y contraseña contra el backend, adjuntar el token a peticiones protegidas y SHALL cerrar la sesión cuando expire o el backend devuelva 401. SHALL evitar mostrar pantallas protegidas a usuarios sin sesión válida.

#### Scenario: Login correcto
- **WHEN** un usuario ingresa credenciales válidas
- **THEN** accede al dashboard y sus siguientes solicitudes llevan el token

#### Scenario: Sesión inválida
- **WHEN** una solicitud autenticada devuelve 401
- **THEN** se descarta la sesión y se muestra el login

### Requirement: Permisos visibles
La navegación SHALL mostrar gestión de usuarios y edición de planes sólo al Administrador, gestión familiar al Administrador/Vendedor y cobros al Administrador/Contador/Cobrador; las lecturas permitidas SHALL estar disponibles a los roles autenticados.

#### Scenario: Vendedor
- **WHEN** inicia sesión un Vendedor
- **THEN** puede gestionar grupos pero no encuentra formularios para crear usuarios o tarifas

### Requirement: URL de API configurable
La URL base del backend SHALL configurarse mediante variable de entorno al desplegar o iniciar y SHALL poder mantener el mismo origen mediante un proxy local.

#### Scenario: API configurada
- **WHEN** se establece una URL base distinta
- **THEN** el login y todas las secciones consumen esa URL sin cambiar código fuente
