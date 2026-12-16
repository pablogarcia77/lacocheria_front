# Spec Delta

## Purpose

Operar desde el navegador la totalidad de las funciones actuales del backend y consultar los datos e historiales económicos asociados.

## ADDED Requirements

### Requirement: Planes y tarifas
El Administrador SHALL poder crear, editar y archivar planes con rango etario, parcela/cremación, beneficios médicos y descuentos de farmacia/enfermería; SHALL poder registrar tarifas mensuales y cargos por adherente con fecha de vigencia y consultar todo el historial. Los demás usuarios SHALL poder consultar planes sin modificarlos.

#### Scenario: Actualizar tarifa
- **WHEN** un Administrador agrega una tarifa válida
- **THEN** ve el nuevo histórico y las cuotas abiertas afectadas reflejan el importe actualizado

### Requirement: Usuarios y roles
El Administrador SHALL poder listar, crear, modificar y eliminar usuarios y asignar los cuatro roles admitidos; SHALL poder cambiar la contraseña sin exponer hashes.

#### Scenario: Crear cobrador
- **WHEN** el Administrador registra un usuario con rol Cobrador
- **THEN** el nuevo usuario figura en el listado y puede iniciar sesión

### Requirement: Grupos familiares
Administrador y Vendedor SHALL poder crear, editar y eliminar grupos, seleccionar un plan compartido y gestionar titular, cónyuge, hijos y adherentes con DNI, nombre, nacimiento, teléfono y domicilio.

#### Scenario: Registrar familia
- **WHEN** se registra un titular y un adherente con sus nacimientos y un plan existente
- **THEN** el grupo aparece con sus integrantes y cobertura seleccionada

### Requirement: Cuotas y pagos
Administrador, Contador y Cobrador SHALL poder generar cuotas por grupo y período, consultar estado, pagos e historial de ajustes, y registrar pagos manuales incluidos atrasados; SHALL mostrar errores de conflictos y pagos nuevos superiores al saldo. Cuando una nueva tarifa deje el importe de una cuota abierta por debajo de cobros anteriores, SHALL mostrarse el importe actualizado, el cobro histórico y el saldo sin deuda, sin ocultar el excedente cobrado.

#### Scenario: Cobro atrasado
- **WHEN** un Cobrador ingresa fecha posterior al mes de la cuota y monto permitido
- **THEN** el pago queda visible con fecha y referencia originales y el saldo cambia

#### Scenario: Rebaja posterior a un pago parcial
- **WHEN** el importe de una cuota con pagos parciales se reduce por debajo de lo cobrado
- **THEN** la interfaz muestra la cuota pagada, el pago original y el ajuste histórico sin permitir nuevos cobros
