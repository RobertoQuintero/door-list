<!--
Sync Impact Report (temporal; retirar antes del commit)
- Versión: plantilla sin ratificar → 1.0.0 (primera adopción).
- Principios: cinco espacios de plantilla → I. Método; II. Calendario;
  III. Identidad y cantidad; IV. Aforo; V. Acceso.
- Secciones añadidas: Restricciones de aplicación; Flujo de trabajo y revisión;
  Governance con enmiendas, versionado y cumplimiento.
- Secciones eliminadas: ninguna disposición normativa previa; solo ejemplos.
- TODOs o placeholders diferidos: ninguno.
- Solo se actualiza esta constitución; las plantillas y comandos la leen en ejecución.
-->

# Door List Constitution

## Core Principles

### I. Método

- Toda feature nueva o cambio de comportamiento DEBE partir de una spec en `specs/`
  antes de modificar el producto. Un prompt suelto no sustituye esa spec.
- Toda regla de negocio implementada en código, triggers o funciones SQL DEBE estar
  también explicada en una spec. Ninguno de esos mecanismos puede ser su única fuente.
- Todo cambio de esquema DEBE registrarse en una migración nueva dentro de
  `supabase/migrations/`. Las migraciones ya aplicadas NO DEBEN reescribirse.

Estas reglas permiten revisar las decisiones del producto y reproducir la evolución
 de la base de datos sin perder su historial.

### II. Calendario

- Toda fecha persistida DEBE guardarse en UTC y cada evento DEBE guardar su propia
  zona horaria.
- Mostrar fechas, abrir o cerrar el registro y permitir el ingreso DEBE calcularse
  con la zona horaria del evento, nunca con una constante que la sustituya.
- El cierre del registro y los límites de la ventana de ingreso DEBEN ser campos
  explícitos del evento. NO DEBEN deducirse de «el día del evento».

La spec DEBE precisar los límites temporales aplicables para permitir su verificación
incluso cuando el evento y quien lo consulta estén en zonas distintas.

### III. Identidad y cantidad

- Cada entrada (`Ticket`) DEBE identificar a un asistente.
- La cantidad de entradas que puede reservar un email DEBE decidirse en la spec.
  Un índice único NO DEBE decidir esa política implícitamente; las restricciones
  de persistencia DEBEN corresponder a la política especificada.
- Toda reserva con email sin verificar DEBE caducar y liberar su cupo. La spec
  DEBE definir el plazo de caducidad y el comportamiento verificable de liberación.

La identidad del asistente y la cantidad reservable son decisiones distintas;
las reservas pendientes no pueden retener capacidad indefinidamente.

### IV. Aforo

- Toda regla de aforo DEBE tener en su spec un criterio de aceptación con números
  concretos de capacidad, consumo y resultado esperado.
- El aforo del evento DEBE ser el límite global. Un cupo por tipo de entrada
  (`TicketType`) solo DEBE imponerse como límite estricto si el organizador lo declara.
- Ningún límite DEBE bajarse por debajo de lo ya consumido. La spec DEBE definir
  qué estados consumen cupo y aplicar esa definición al validar los cambios.
- Un evento NO DEBE publicarse sin al menos un tipo de entrada con cupo disponible.

Por ejemplo, con aforo global de 100 y consumo de 100, una reserva adicional DEBE
rechazarse; con consumo de 60, reducir ese aforo a 59 DEBE rechazarse. Cada spec
DEBE cubrir también con números las reglas particulares de sus tipos de entrada.

### V. Acceso

- Todo identificador que viaje en un QR o una URL pública DEBE ser imposible de
  adivinar o enumerar en la práctica. La spec DEBE definir criterios verificables
  sobre su generación no predecible y su resistencia a la enumeración.
- La vista pública de esos identificadores NO DEBE mostrar nombre ni email.
- Operar la puerta DEBE ser un rol por evento, separado de editar y exportar.
  Conceder acceso a puerta NO DEBE conceder esos otros permisos.
- Una entrada revocada DEBE conservarse en la base con su estado y DEBE incluirse
  en la exportación de auditoría. DEBE salir de la lista operativa.

La operación de acceso debe proteger la identidad pública de los asistentes y
conservar la evidencia necesaria para auditar las entradas revocadas.

## Restricciones de aplicación

`Event`, `TicketType`, `Ticket` y `Registration` DEBEN conservar un significado único
y consistente; NO DEBEN usarse como sinónimos. Las specs DEBEN explicar cómo las
reglas afectan a las entidades correspondientes.

Los detalles delegados a una spec, como cantidad por email, plazo de caducidad,
estados que consumen cupo o límites temporales inclusivos o exclusivos, DEBEN
resolverse allí antes de implementar el comportamiento correspondiente.

Una divergencia del producto existente respecto de esta constitución DEBE
registrarse como trabajo pendiente en una spec. No autoriza cambios de producto
sin especificación ni reescrituras de migraciones aplicadas.

## Flujo de trabajo y revisión

Antes de implementar una feature o cambio de comportamiento, la revisión DEBE
confirmar que existe una spec en `specs/`, que explica las reglas afectadas y que
contiene criterios de aceptación verificables, con números para toda regla de aforo.

Cada revisión de implementación DEBE comprobar la correspondencia entre spec y
código, incluidas las reglas implementadas en SQL. Cuando haya cambios de esquema,
DEBE comprobar además que se incorporan en migraciones nuevas.

La validación DEBE aportar evidencia para los criterios aplicables de calendario,
caducidad y liberación de cupo, aforo, privacidad, permisos y conservación de
revocadas. Una revisión con incumplimientos pendientes NO DEBE aprobar el cambio.

## Governance

Esta constitución rige las decisiones del producto y sus specs. Las instrucciones
operativas del repositorio DEBEN aplicarse de forma compatible con sus principios.
Las reglas no negociables NO PUEDEN exceptuarse mediante un prompt, una decisión
de implementación ni una restricción incidental de base de datos.

Toda enmienda DEBE documentar la regla afectada, el motivo, el impacto sobre specs
e implementaciones existentes y, si procede, el plan de transición. DEBE contar
con aprobación explícita del responsable del proyecto antes de adoptarse. Una
spec o implementación por sí sola NO modifica esta constitución.

El versionado DEBE seguir SemVer: MAJOR para eliminar o redefinir principios de
forma incompatible; MINOR para añadir principios o ampliar materialmente las
obligaciones; PATCH para aclaraciones sin cambio normativo. La fecha original de
ratificación DEBE conservarse y la de última enmienda DEBE actualizarse con cada
modificación normativa aprobada.

Toda revisión de spec, plan e implementación DEBE comprobar el cumplimiento de
esta constitución y registrar las divergencias y su resolución. El informe HTML
de impacto al inicio es material temporal de revisión y DEBE retirarse antes
del commit; no forma parte de las reglas de gobierno.

**Version**: 1.0.0 | **Ratified**: 2026-12-03 | **Last Amended**: 2026-12-03
