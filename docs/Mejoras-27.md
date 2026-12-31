# MotoDriver · Ensayo 0.9.9

Publicado el 31 de diciembre de 2026 desde `6fecda4` en main. [APK de ensayo y sumas](https://github.com/jeffersonmgr07/mototaxi/releases/tag/piloto-v0.9.9-ensayo). La publicación incluye el alcance actual de las 27 mejoras. Los estados de la tabla reflejan las verificaciones funcionales pendientes.

## Alcance y trazabilidad

- **B** corresponde a la base de GitHub `4b26292`. Incluye el trabajo previo sobre el ciclo, las búsquedas grupales y el soporte. Se conserva la migración de soporte original.
- **S** corresponde al esquema incremental y pruebas de `825a9e9`, con ajustes en `80dca0c` y `a743ee9`. El archivo es `supabase/postgis/20261231070000_continuity.sql`. Se ejecutó en PGlite y Supabase. Las filas con S dependen de esa revisión del servidor. Las demás no requieren una migración nueva.
- **U** corresponde a las pantallas de `80dca0c` y sus ajustes y pruebas en `a743ee9`. Los archivos de interfaz de la tabla están en `web/`. Ambas entradas HTML son idénticas. La caché de `sw.js` incorpora los módulos de atención y países.
- **A** corresponde a `aa84d3b`, con ajuste en `a743ee9`. Se prepararon `android/build.sh`, `android/MainActivity.java` y `.github/workflows/android.yml` para pasajero y conductor, código 18. Todas las filas necesitan validación en dispositivo. No se identificó una aplicación separada de reparto en el proceso de compilación.
- Supabase registró `20261231063626_motodriver_099_continuity`. Se comprobó RLS en presence y replacements, sin lectura directa para authenticated. Se verificó el disparador de identidad y la actualización del mapa configurada en 20 segundos. Se preservaron cuentas y viajes.

## Matriz de seguimiento

Las pruebas indicadas pasaron localmente salvo donde se señala solo inspección. El DOM simulado verifica comportamiento sin comprobar la apariencia. La referencia de cada fila identifica el conjunto de commits anterior.

| Nº | Componente y estado | Archivos y cambios | Evidencia y verificación pendiente |
|---|---|---|---|
|001|Calificación · En pruebas|B S U · service.js, piloto.js · rating_info|Se conservaron estrellas y etiquetas. La placa corresponde al servicio. Probar foto y destino con varios viajes pendientes.|
|002|Incidente de pasajero · En pruebas|S U · driver.js, care.js · support|Reporte de pasajero y formulario simulados. Revisar la resolución con un administrador.|
|003|Objetos olvidados · En pruebas|S U · care.js · recover, recover_opt|Se verificó el permiso, su revocación y la solicitud de ayuda. Probar llamadas y vencimiento en teléfono.|
|004|Menú superior · En desarrollo|B U · city.css, driver.js|Se revisó el orden menú, título y cierre. Falta prueba visual y reparto.|
|005|Notificaciones · En pruebas|B S U · city.js, city.css · notices|Se comprobó la consulta de novedades del viaje. Verificar la sección de ambos roles y navegación.|
|006|Direcciones · En pruebas|S U · city.js · personal_data|Lectura, guardado y rechazo de revisión obsoleta. Probar migración voluntaria, edición del nombre y reinstalación con dos equipos.|
|007|Seguridad de pasajero · En pruebas|S U · care.js, piloto.js, index.html, piloto.html · emergency|Se comprobó selector internacional, Perú, guardado y aislamiento. Verificar formato móvil de otros países.|
|008|Mapa de disponibilidad · En pruebas|S U · city.js, market.js · presence, nearby|La consulta excluye ocupados y devuelve solo posición redondeada, color y vigencia. Probar movimiento, cobertura y consumo. Sin orientación ni interpolación.|
|009|Seguridad de conductor · En pruebas|S U · care.js, piloto.js · emergency|Se probó el editor compartido y la autorización para recuperar objetos. Comprobar cambios desde un segundo teléfono.|
|010|Incidente de conductor · En pruebas|S U · driver.js, care.js · report, cases|Se verificó el acceso por participante y los formularios compartidos. Falta probar un incidente completo del conductor hasta su cierre.|
|011|Objeto encontrado · En pruebas|S U · driver.js, care.js · notices|El conductor reporta, el pasajero recibe la novedad y se rechaza el rol incorrecto. Sin foto ni push nuevo.|
|012|Mis ingresos · En pruebas|B S · driver.js · history|Se probó el historial tras finalizar viajes. Revisar los desgloses con cambio de día en Lima y paginación. Sin cambios de comisión.|
|013|Buenos conductores · En pruebas|B · service.js|Inspección de la información del programa. Confirmar textos en APK. Sin activación de premios.|
|014|Avatares · En pruebas|S U · market.js, piloto.js, service.js, city.css|El simulador distingue colores y prueba el valor por defecto. Verificar prioridad de foto tras aprobar otro vehículo.|
|015|Perfil de conductor · En desarrollo|S U · piloto.js, care.js, index.html, piloto.html · keep_identity|Inspección de edición por sección y control de identidad. Falta validar permisos, cambios en pagos y sesión real.|
|016|Cambio de vehículo · En pruebas|S U · care.js · replacements|Se rechazaron duplicado, entrega prematura y aprobación sin expediente. La placa cambia solo al aprobar. Validar Storage real, documentos y vehículo en servicio.|
|017|Revisión de solicitud · En pruebas|S U · market.js · presence, options|Dos registros del mismo conductor cuentan una vez. La oferta lo excluye. Verificar desplazamiento y expiración con varios móviles.|
|018|Llegada estimada · En pruebas|B · market.js|Inspección del texto y unidad min. Verificar tiempos reales con y sin GPS.|
|019|Comunicación · En pruebas|B U · market.js, city.js|Enlaces de contacto con permiso y orden revisados. El icono es propio. Probar apertura de WhatsApp y teléfono en Android.|
|020|Conectividad · En pruebas|B · piloto.js, city.css|Inspección de los estados de procesamiento y recuperación. Probar modo avión y superposición con controles.|
|021|Motivos de cancelación · En pruebas|B · market.js, city.js · cancel_unit, cancel_group|Persisten motivo y actor. Probar texto libre y regreso en pantalla. Sin sanciones automáticas.|
|022|Aviso de cancelación · En pruebas|B · market.js · cancellations, ack_cancel|Se verificaron consulta, acuse y liberación del saldo retenido. Probar aviso con pantalla bloqueada.|
|023|Regreso al mapa · En pruebas|B · piloto.js, market.js, city.js|Se probó el estado sin viajes tras cancelar y la conservación de otra unidad. Revisar transición en Android.|
|024|GPS de recojo · En pruebas|B · city.js · follow, finished|Planificador simulado y GPS de servicio. Verificar reanudación, permisos denegados y fin de servicio sin duplicar el destino.|
|025|Tarifa por unidad · En pruebas|B U · market.js, care.js|Capacidad de 1 a 12 pasajeros. La suma simulada de S/ 3 y S/ 4 excluye una unidad cancelada. Comprobar importes en pantalla.|
|026|Confirmación de grupo · En pruebas|B · market.js, city.js · ask|Inspección del diálogo y cálculo de unidades. Verificar aceptar y volver en WebView.|
|027|Asignaciones independientes · En pruebas|B S U · market.js, care.js · group_api, groups|Pasaron grupos de 5, 6 y 8, renovación tras vencer, repetición de confirmación, cancelación parcial y total. Pendientes transacciones simultáneas reales, desconexiones y reconexión con tarifas distintas.|

## Verificación y salida

1. Ejecutar `npm ci --ignore-scripts` y `npm test`. La suite local pasó con `tests/run.mjs`, `tests/group-live.sql`, `tests/care.sql`, `tests/city.mjs`, `tests/care.mjs`, descargas y pagos simulados. PGlite sustituye la resolución de polígonos y simula el catálogo de Storage. No escribir los datos de prueba en el proyecto alojado.
2. Para reproducir la migración incremental en una copia de pruebas con PostGIS, aplicarla después de `20261230193000_support.sql`. Verificar que la definición real de moto.care no haya cambiado. Probar RLS con dos cuentas, un tercero sin acceso y administrador con segundo factor. Confirmar que una revisión no pueda aprobar documentos ajenos. Usar enlaces de 60 segundos. Validar aprobación concurrente con un viaje activo y revisar la habilitación de zonas para la nueva placa.
3. Confirmar los parámetros del piloto antes de producción. Las opciones existentes usan 3 km, vigencia de 60 segundos y recuperación reciente de 24 horas. La consulta del mapa propone 20 segundos, con posición a tres decimales. El contador considera la primera solicitud visible durante 15 segundos como máximo desde la última señal. No equivale a una lectura confirmada. La consulta del panel ocurre al abrir la sección. El cambio de vehículo conserva la unidad anterior durante la revisión según el flujo existente.
4. Ejecutar `python tests/mobile.py` con Playwright y Chrome. El flujo [Pilot checks](https://github.com/jeffersonmgr07/mototaxi/actions/runs/52917082915) pasó en Chrome para ambos roles con servicios simulados. Verificar sobre Android real los dos escenarios de cancelación, pérdida de red y sincronización después de reinstalar. Para cinco pasajeros, aceptar una unidad, dejar vencer la segunda, renovar y completar a otro precio. Verificar también cancelación de la pendiente, retenciones por unidad y ausencia de doble cobro.
5. [Android pilot](https://github.com/jeffersonmgr07/mototaxi/actions/runs/52917082936) compiló ambas APK de ensayo con firma temporal. El flujo descargó ambas y verificó sus sumas SHA-256. Cloudflare Pages informó éxito en ambos proyectos. Quedan pendientes las pruebas con teléfonos físicos y la firma permanente para distribución definitiva.
