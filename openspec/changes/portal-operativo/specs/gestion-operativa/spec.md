# Spec Delta

## Purpose

Operar desde el navegador la totalidad de las funciones actuales del backend y consultar los datos e historiales económicos asociados.

## ADDED Requirements

### Requirement: Resumen operativo
El tablero SHALL mostrar indicadores navegables de familias registradas, planes activos y, solo al Administrador, usuarios habilitados. SHALL mostrar los grupos sin elección funeraria usando los datos del padrón, sin atribuirles deuda ni mora. SHALL ofrecer acceso a caja y, para Administrador y Vendedor, al alta de familia. La actividad SHALL alternar los grupos registrados y los grupos sin elección funeraria, mostrando plan, integrantes y accesos a ficha y caja. No SHALL presentar cobranza del período ni saldos agregados mientras la API no los provea.

#### Scenario: Atender un grupo pendiente
- **WHEN** se selecciona «Atención pendiente» y se abre un grupo sin elección funeraria
- **THEN** se ve la ficha de ese grupo; desde la misma fila se puede abrir su caja con el grupo preseleccionado

#### Scenario: Iniciar una atención desde el resumen
- **WHEN** un Administrador o Vendedor selecciona «+ Nuevo grupo familiar»
- **THEN** se abre directamente el formulario de alta sin cambiar los permisos del padrón

### Requirement: Planes y tarifas
El Administrador SHALL poder crear, editar y archivar planes con rango etario, parcela y cremación incluidas simultáneamente sin seleccionarlas en el formulario, beneficios médicos y descuentos de farmacia/enfermería; SHALL poder registrar tarifas mensuales y cargos por adherente con fecha de vigencia y consultar todo el historial. Los demás usuarios SHALL poder consultar planes sin modificarlos.

#### Scenario: Consultar activos y archivados
- **WHEN** el operador cambia entre Activos y Archivados, o busca por nombre o código
- **THEN** el catálogo filtra planes en su pestaña sin pedir un ID conocido, muestra conteos, beneficios, edades y cuota en ARS, y permite consultar un plan archivado sin editarlo

#### Scenario: Contexto y archivo del plan
- **WHEN** el Administrador elige archivar un plan
- **THEN** se muestra una confirmación con la cantidad de grupos registrados vinculados; al confirmar, el plan sigue disponible en Archivados y los grupos no se eliminan

#### Scenario: Historial comparativo
- **WHEN** el operador consulta Historial de tarifas
- **THEN** ve importes ARS, fecha de vigencia y registro, variación porcentual de cuota frente a la tarifa anterior (sin porcentaje cuando la base sea cero), y la regla de día 1 y seis meses junto al alta de tarifa

#### Scenario: Actualizar tarifa
- **WHEN** un Administrador agrega una tarifa válida
- **THEN** ve el nuevo histórico y las cuotas abiertas afectadas reflejan el importe actualizado

#### Scenario: Alta de plan con ambas alternativas
- **WHEN** el Administrador crea o consulta un plan
- **THEN** la interfaz muestra parcela y cremación incluidas, sin una selección excluyente

### Requirement: Usuarios y roles
El Administrador SHALL poder listar, crear y modificar cuentas y asignar los cuatro roles admitidos; SHALL poder restablecer contraseñas sin exponer hashes. La interfaz SHALL mostrar KPIs de cuentas activas, administradores activos, operadores/caja activos y suspendidas, buscar por usuario, filtrar por rol/estado y ofrecer pestañas «Cuentas» y «Roles y permisos» con matriz fiel a los permisos del servidor. La baja irreversible SHALL sustituirse en la interfaz por suspensión/reactivación confirmada, sin permitir suspender la propia cuenta ni el último administrador activo. No SHALL inventar nombres personales ni últimos accesos ausentes de la API.

#### Scenario: Crear cobrador
- **WHEN** el Administrador registra un usuario con rol Cobrador
- **THEN** el nuevo usuario figura en el listado y puede iniciar sesión

#### Scenario: Crear cuenta y entregar clave temporal
- **WHEN** el Administrador crea una cuenta con usuario, rol y contraseña temporal
- **THEN** ve el resumen de permisos elegido y puede copiar la clave temporal antes de cerrar la confirmación; el sistema no simula envío de invitaciones

#### Scenario: Suspender y reactivar
- **WHEN** el Administrador confirma la suspensión de otra cuenta con permisos suficientes
- **THEN** el estado y los KPIs cambian, el acceso actual del usuario suspendido deja de funcionar y puede reactivarse desde la misma tabla

#### Scenario: Proteger la administración
- **WHEN** se intenta cambiar el rol o suspender la cuenta propia o el último administrador activo
- **THEN** la interfaz explica el bloqueo y el servidor rechaza cualquier operación que eluda la interfaz

### Requirement: Grupos familiares
Administrador y Vendedor SHALL poder crear, editar y eliminar definitivamente grupos sin cuotas registradas, seleccionar un plan compartido y registrar la elección del titular entre parcela o cremación para su grupo, además de gestionar titular, cónyuge, hijos y adherentes con DNI, nombre, nacimiento, teléfono y domicilio. Los grupos previos sin elección registrada SHALL mostrarse como pendientes de elección. El padrón SHALL mostrar conteos reales de grupos, integrantes y elecciones pendientes, permitir buscar por número de grupo o por DNI/nombre y apellido de cualquiera de sus integrantes (sin distinguir mayúsculas ni acentos) y filtrar por plan. Un plan archivado SHALL permanecer identificable en grupos existentes. No SHALL atribuirse un estado activo individual ni deuda global a grupos sin datos que los respalden.

#### Scenario: Registrar familia
- **WHEN** se registra un titular y un adherente con sus nacimientos, un plan existente y una opción funeraria elegida
- **THEN** el grupo aparece con sus integrantes, plan y elección del titular

#### Scenario: Buscar un grupo por integrante
- **WHEN** se ingresa un DNI con o sin puntos, o el nombre y apellido de un integrante
- **THEN** se muestran únicamente los grupos que contienen un integrante coincidente; las sugerencias destacan en negrita el nombre y apellido del titular y presentan el número de grupo y la cantidad de integrantes en letra más pequeña; al seleccionar una se abre el detalle, sin perder los datos del padrón al limpiar la búsqueda

#### Scenario: Filtrar padrón y consultar integrantes
- **WHEN** el operador filtra por plan archivado o abre una familia
- **THEN** el listado conserva sus KPIs globales, muestra las coincidencias y distingue el plan archivado; el detalle expone vínculos, nacimiento, edad al día de consulta y contacto de todos los integrantes

#### Scenario: Baja definitiva con historial de cuotas
- **WHEN** el Administrador o Vendedor abre el menú de eliminación de un grupo con cuotas registradas
- **THEN** la confirmación explica que no existe archivo lógico y deshabilita la eliminación; el backend rechaza cualquier intento de baja que pudiera dejar cuotas huérfanas

#### Scenario: Baja definitiva sin cuotas
- **WHEN** se confirma la baja de un grupo sin cuotas
- **THEN** desaparece del padrón y sus indicadores se recalculan

#### Scenario: Ir a cobranza desde un grupo
- **WHEN** el operador abre «Ver cuotas» desde la tabla o ficha de una familia
- **THEN** `/cuotas?familyId=<id>` abre Cuotas y pagos con ese grupo preseleccionado sin modificar la búsqueda habitual sin parámetro

### Requirement: Cuotas y pagos
Administrador, Contador y Cobrador SHALL poder generar cuotas por grupo y período, consultar estado, pagos e historial de ajustes, y registrar pagos manuales incluidos atrasados; SHALL mostrar errores de conflictos y pagos nuevos superiores al saldo. La caja SHALL permitir buscar un grupo por integrante o número, elegir por teclado, preseleccionar la cuota abierta más antigua, mostrar deuda y estado calculados sólo sobre cuotas registradas, registrar método informativo de pago y calcular vuelto en efectivo. SHALL permitir imprimir constancias internas tras el cobro y desde el historial. Cuando una nueva tarifa deje el importe de una cuota abierta por debajo de cobros anteriores, SHALL mostrarse el importe actualizado, el cobro histórico y el saldo sin deuda, sin ocultar el excedente cobrado. No SHALL atribuir carencia/suspensión ni ofrecer anulación sin reglas y endpoints disponibles.

#### Scenario: Identificar el grupo antes de cobrar
- **WHEN** se busca por DNI o nombre y apellido de cualquier integrante
- **THEN** cada sugerencia muestra el nombre y apellido del titular en negrita y el número de grupo y cantidad de integrantes en letra más pequeña, y permite seleccionar el grupo

#### Scenario: Cobro en mostrador
- **WHEN** el operador selecciona un grupo y registra un pago válido para la cuota abierta más antigua
- **THEN** el sistema actualiza la deuda, ofrece imprimir la constancia y permite avanzar al siguiente cliente con foco en el buscador

#### Scenario: Cobro atrasado
- **WHEN** un Cobrador ingresa fecha posterior al mes de la cuota y monto permitido
- **THEN** el pago queda visible con fecha y referencia originales y el saldo cambia

#### Scenario: Rebaja posterior a un pago parcial
- **WHEN** el importe de una cuota con pagos parciales se reduce por debajo de lo cobrado
- **THEN** la interfaz muestra la cuota pagada, el pago original y el ajuste histórico sin permitir nuevos cobros
