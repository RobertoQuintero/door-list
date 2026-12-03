# Auditoría de decisiones de producto implícitas

Fecha: 3 de diciembre de 2026.

Esta revisión busca reglas de producto fijadas por la implementación, no bugs. Se contrastaron los flujos públicos, administración, correo, puerta y migraciones con `PRODUCT.md`, `README.md`, `DESIGN.md` y los documentos de `docs/`. «Implícita» significa que no encontré una definición o justificación de producto en esos documentos; no permite afirmar que nunca se haya conversado fuera del repositorio. Los supuestos siguientes son inferencias, no intenciones atribuidas a sus autores. Las alternativas son opciones para decidir, no cambios aprobados.

Se excluyen como hallazgos las capacidades ya declaradas, como usar QR, controlar cupos, exportar CSV o disponer de personal de puerta. Se examinan las políticas concretas que esas capacidades incorporan.

## 1. Un correo representa a un único asistente por evento

- **Dónde vive:** `supabase/migrations/20261027010000_add_public_registrations.sql:12` (índice único por evento y correo normalizado) y `supabase/migrations/20261027040000_fix_ticket_registration_reference.sql`, función `create_public_registration` (`on conflict`).
- **Decisión incorporada:** un correo no puede obtener dos registros para el mismo evento, aunque cambien el nombre o el tipo de entrada. Cada registro emite un solo ticket.
- **Supuesto inferido:** cada asistente dispone de un correo propio y reserva individualmente; impedir duplicados compensa excluir reservas familiares o de grupo.
- **Otra opción razonable:** separar comprador y asistentes, permitiendo varias entradas nominativas bajo un correo con un límite de cantidad.

## 2. Declarar un correo basta para ocupar un lugar

- **Dónde vive:** `app/api/registrations/route.ts`, función `POST`; `supabase/migrations/20261027040000_fix_ticket_registration_reference.sql:22`; `supabase/migrations/20261027030000_issue_registration_tickets.sql`, trigger `issue_ticket_after_registration`.
- **Decisión incorporada:** nombre y correo con formato válido generan un registro y ticket inmediatamente, sin comprobar la titularidad del buzón ni pedir una cuenta al asistente.
- **Supuesto inferido:** reducir pasos importa más que verificar identidad antes de consumir cupo.
- **Otra opción razonable:** reservar temporalmente el lugar y confirmarlo mediante un enlace enviado al correo, liberándolo si no se confirma.

## 3. La emisión de entrada no depende de un cobro

- **Dónde vive:** `supabase/migrations/20261027040000_fix_ticket_registration_reference.sql`, inserción del registro; `supabase/migrations/20261027030000_issue_registration_tickets.sql:29`, emisión automática; `app/eventos/[eventId]/registro/page.tsx`, formulario de confirmación.
- **Decisión incorporada:** confirmar el registro basta para recibir una entrada válida. El flujo no exige precio, pago ni aprobación de un cobro externo.
- **Supuesto inferido:** el producto sirve para reservas gratuitas o para eventos cuyo cobro se resuelve fuera de Door List.
- **Otra opción razonable:** distinguir reserva y entrada confirmada, emitiendo esta última después de acreditar un pago o recibir aprobación del organizador.

## 4. Un registro confirmado consume cupo aunque se revoque su entrada

- **Dónde vive:** `supabase/migrations/20261027040000_fix_ticket_registration_reference.sql:56` y `supabase/migrations/20261027020000_add_public_event_listing.sql`, conteos de `registrations` sin filtrar el estado del ticket.
- **Decisión incorporada:** la disponibilidad depende de los registros existentes; revocar un ticket por sí solo no devuelve su lugar al inventario ni permite repetir el correo del registro.
- **Supuesto inferido:** el cupo mide reservas históricas comprometidas, o una baja requiere un proceso distinto de revocar el acceso.
- **Otra opción razonable:** definir una cancelación que libere cupo y permita reservar de nuevo. El README explica que las revocadas se excluyen de ciertos reportes, pero no define esta política de reposición.

## 5. El aforo se reparte en bolsas rígidas por tipo de entrada

- **Dónde vive:** `supabase/migrations/20261027000000_add_event_capacity_guard.sql`, funciones `enforce_ticket_capacity` y `enforce_event_capacity`; `app/organizador/page.tsx`, cálculo de `allocated` y `remaining`.
- **Decisión incorporada:** la suma de cupos de tipos no puede superar el aforo total. Un tipo agotado deja de aceptar registros aunque otro conserve lugares.
- **Supuesto inferido:** los tipos representan bloques exclusivos de inventario y no categorías que comparten toda la sala.
- **Otra opción razonable:** un fondo común de aforo con máximos por categoría, permitiendo que la demanda utilice lugares no reservados a otra categoría.

## 6. Crear un evento equivale a publicarlo

- **Dónde vive:** `supabase/migrations/20261026232449_create_events_and_ticket_types.sql:1` y `:9` (estados y valor predeterminado); `app/organizador/page.tsx`, función `save`.
- **Decisión incorporada:** no hay fase de borrador; el evento nace publicado. Aparece en el catálogo cuando tiene tipos con disponibilidad.
- **Supuesto inferido:** el organizador prepara el evento en una sesión y no necesita revisión ni lanzamiento coordinado.
- **Otra opción razonable:** crear borradores y publicar mediante una acción explícita después de revisar datos y tipos de entrada.

## 7. El catálogo sirve para reservar, no para mostrar toda la programación

- **Dónde vive:** `supabase/migrations/20261027020000_add_public_event_listing.sql:32` (`having` con disponibilidad positiva); `app/public-events-client.tsx`, `EventCard`.
- **Decisión incorporada:** los eventos agotados desaparecen del catálogo en vez de conservar una ficha con ese estado; se muestran cantidades exactas de lugares.
- **Supuesto inferido:** solo merece atención aquello que aún se puede reservar y la disponibilidad exacta ayuda a decidir.
- **Otra opción razonable:** mantener los eventos agotados visibles con opción de lista de espera, para comunicar la programación y medir demanda insatisfecha.

## 8. El registro cierra por día, no por hora de inicio

- **Dónde vive:** `supabase/migrations/20261027040000_fix_ticket_registration_reference.sql:39` y `supabase/migrations/20261027020000_add_public_event_listing.sql`, comparación de fechas locales.
- **Decisión incorporada:** un evento iniciado puede seguir aceptando registros hasta terminar su día calendario, siempre que esté publicado y conserve cupo.
- **Supuesto inferido:** las reservas tardías o en puerta son válidas durante ese día; la hora de inicio no debe cerrar el registro.
- **Otra opción razonable:** una fecha y hora de cierre configurable, independiente del inicio, para admitir tanto cierres anticipados como registros durante el evento.

## 9. Todos los eventos comparten la zona horaria de Ciudad de México

- **Dónde vive:** `lib/format.ts:2`; comparaciones de fechas en `create_public_registration` y `get_public_events`; `supabase/migrations/20261028010000_add_registration_trend.sql`.
- **Decisión incorporada:** presentación de horarios, cierre diario y agrupación de registros usan `America/Mexico_City`, sin una zona por evento.
- **Supuesto inferido:** la operación ocurre en una misma zona y los asistentes interpretan las horas en ella.
- **Otra opción razonable:** guardar la zona horaria del evento y usarla de forma explícita en pantalla, correo y reglas de cierre.

## 10. La primera entrada disponible se convierte en la opción recomendada de hecho

- **Dónde vive:** `app/eventos/[eventId]/registro/page.tsx`, `loadEvent` y `firstAvailable`; `supabase/migrations/20261027010000_add_public_registrations.sql:60`, orden por creación del tipo.
- **Decisión incorporada:** el formulario preselecciona el primer tipo disponible según su antigüedad, de modo que se puede confirmar sin elegir activamente entre categorías.
- **Supuesto inferido:** el primer tipo creado es una opción apropiada para la mayoría; ahorrar una interacción compensa orientar la selección.
- **Otra opción razonable:** exigir una selección consciente, o permitir al organizador definir orden y opción predeterminada.

## 11. Poseer el código da acceso a la entrada y a los datos asociados

- **Dónde vive:** `supabase/migrations/20261027030000_issue_registration_tickets.sql`, función `get_public_ticket` y permiso a `anon`; `app/entradas/[code]/page.tsx`, carga por código y `maskEmail`.
- **Decisión incorporada:** no se exige autenticación para consultar una entrada con su código. La función devuelve nombre y correo completos, aunque la pantalla enmascare el correo; el mismo código sirve para validarla en puerta.
- **Supuesto inferido:** custodiar el enlace o QR es suficiente para proteger la consulta y la credencial de acceso.
- **Otra opción razonable:** separar la credencial de acceso de la consulta de datos personales y exigir una verificación adicional para ver estos últimos.

## 12. El ticket refleja los datos actuales del evento

- **Dónde vive:** `supabase/migrations/20261027030000_issue_registration_tickets.sql`, joins de `get_public_ticket`; `app/organizador/page.tsx`, función `save`; `lib/ticket-email.ts`, `sendTicketEmail`.
- **Decisión incorporada:** título, fecha, lugar y tipo se consultan desde las entidades actuales; no se conserva una copia de esos datos en la entrada emitida. Una edición cambia la página del ticket, mientras el correo ya enviado conserva los datos anteriores.
- **Supuesto inferido:** la información vigente debe prevalecer y el asistente consultará de nuevo su entrada si hay cambios.
- **Otra opción razonable:** versionar los datos confirmados y acompañar cada cambio relevante con una notificación explícita al asistente.

## 13. Una entrada habilita una sola admisión, sin ventana horaria propia

- **Dónde vive:** `supabase/migrations/20261201010000_add_door_staff.sql:135`, función `check_in_ticket`; `app/api/scan/route.ts`, tratamiento del estado `used`.
- **Decisión incorporada:** el primer check-in cambia la entrada a usada y los siguientes se rechazan. La función decide por evento, permisos y estado del ticket, sin comprobar una hora de apertura o cierre del acceso.
- **Supuesto inferido:** no hay reingresos ni sesiones múltiples y el personal decide cuándo operar la puerta.
- **Otra opción razonable:** definir ventanas de acceso y registrar entradas/salidas o admisiones por sesión si el evento permite reingreso.

## 14. Una entrada revocada se presenta en puerta como no encontrada

- **Dónde vive:** `supabase/migrations/20261201010000_add_door_staff.sql:135`; `supabase/migrations/20261202010000_search_door_attendee.sql`, filtro de estados; `app/api/scan/route.ts`.
- **Decisión incorporada:** el operador no recibe una distinción entre código inexistente y entrada revocada, aunque la página pública sí muestra el estado de revocación.
- **Supuesto inferido:** basta con impedir el acceso y conviene limitar la información sobre credenciales anuladas.
- **Otra opción razonable:** informar al personal autorizado de la revocación y de la vía de escalamiento, para resolver disputas sin tratar al asistente como desconocido.

## 15. El evento pertenece a una persona, no a un equipo organizador

- **Dónde vive:** `supabase/migrations/20261026232449_create_events_and_ticket_types.sql:10` y políticas de escritura; `supabase/migrations/20261028000000_add_organizer_dashboard.sql`, filtros por `created_by`; `supabase/migrations/20261201010000_add_door_staff.sql`, permisos de puerta.
- **Decisión incorporada:** crear, editar y consultar reportes depende del propietario individual. El personal adicional puede operar puerta, pero no recibe la capacidad de coorganizar.
- **Supuesto inferido:** basta una persona responsable de administrar cada evento y la colaboración se limita al acceso.
- **Otra opción razonable:** organizaciones o equipos con varios administradores y roles por evento, permitiendo continuidad si cambia la persona responsable.

## 16. El fallo de correo se resuelve guardando la entrada o recurriendo al organizador

- **Dónde vive:** `app/api/registrations/route.ts`, respuesta `201` con `emailSent: false`; `app/eventos/[eventId]/registro/page.tsx`, confirmación; `app/api/events/[eventId]/registrations/[registrationId]/resend/route.ts`, reenvío autenticado.
- **Decisión incorporada:** el registro queda confirmado aunque falle el envío; se pide al asistente guardar la entrada. El reenvío implementado depende del organizador, sin un flujo público de recuperación por correo.
- **Supuesto inferido:** conservar el enlace y la asistencia manual son suficientes para recuperar el acceso. La auditoría anterior ya menciona que el correo no revierte el registro; lo pendiente es explicitar quién asume la recuperación.
- **Otra opción razonable:** reintentos automáticos de entrega y recuperación pública mediante un enlace enviado al buzón, conservando el registro confirmado.

## Decisiones que conviene explicitar primero

1. **Quién puede reservar y cuántas entradas:** puntos 1–3, porque delimitan el público y el modelo comercial.
2. **Qué compromete y qué libera un lugar:** puntos 4–5, porque definen la promesa de disponibilidad.
3. **Qué acredita el derecho de acceso:** puntos 11 y 13–14, porque determinan transferibilidad práctica, reingreso y resolución en puerta.
4. **Cuándo se puede reservar y qué ocurre si cambia el evento:** puntos 6–9 y 12, porque fijan la promesa hecha al asistente.

No se propone adoptar todas las alternativas. Cada punto necesita confirmar la regla vigente o reemplazarla conscientemente, dejando por escrito su alcance y motivo.
