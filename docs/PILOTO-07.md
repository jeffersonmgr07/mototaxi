# MotoDriver 0.7 · Plazas y cobertura

Tras las migraciones de 0.6 aplicar supabase/postgis/20261229090000_fleet.sql una sola vez. Ya fue aplicada al piloto. Para validar, ejecutar npm test. La prueba local usa un sustituto para resolver polígonos. Ejecutar tests/territory.sql dentro de BEGIN y ROLLBACK en PostGIS de pruebas. Nunca conservar el área ficticia.

## Preparación del operador

1. En la web, con rol administrativo y segundo factor, abrir Revisión del piloto → Vehículos y permisos. Revisar modelos, marca, tipo, plazas y características JSON. El nombre del modelo es su clave. Las tres plazas del catálogo son un límite superior.
2. Tras aprobar el expediente, verificar individualmente la placa y registrar la capacidad autorizada de uno a tres. Asignar por nombre exacto las áreas especiales y los bloqueos. Mantener la unidad inactiva si hay dudas. Los permisos corresponden al conductor y placa vigentes. Revisarlos al editar límites o nombres de zona.
3. En Zonas y tarifas dibujar las áreas comprobadas. Para restringir un tipo o modelo, usar por ejemplo `{"bloquear_modelos":["Torito"],"bloquear_tipos":[],"requiere_permiso":true}`. En pendientes y zonas difíciles siempre se exige permiso especial. Si hay superposición se evalúa el área de mayor prioridad en cada extremo. No se evalúa el tránsito intermedio.
4. Activar cobertura solo después de completar la preparación. Al existir alguna zona activa se requieren coordenadas del mapa en ambos extremos. Las solicitudes por texto sin coordenadas quedan bloqueadas. Sin zonas activas, el piloto permite un pasajero a conductores aprobados sin ficha de flota. Para dos o tres se requiere ficha verificada. Nunca se otorgan permisos por pertenecer a una marca.

## Alcance

El usuario declara el número total de personas, incluidos niños. La reserva individual conserva el monto de ensayo de S/ 3. La aceptación por código comprueba plazas y permisos dentro de la misma transacción que la retención. No hay distribución automática de solicitudes. Para cuatro o más personas se muestra una estimación mínima suponiendo tres plazas por unidad y el precio zonal o de ensayo. No se crea ninguna reserva grupal. Pendiente asignación conjunta, negociación, telemetría y calibración.
