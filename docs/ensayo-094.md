# Ensayo Android 0.9.4

## Instalación

Usa un pasajero y dos conductores con identidades distintas, unidades habilitadas y saldo de ensayo. Conserva fuera de la app las direcciones locales que necesites antes de quitar el ensayo anterior. Instala una versión por rol para que Google vuelva a la aplicación correcta. Da permiso de notificaciones a ambas y de ubicación precisa a la de conductor. No uses dinero real.

## Prueba de aceptación en teléfonos

1. Abre Conductor Moto Driver, toca Conectarme y confirma el uso de ubicación. Verifica que se vea la notificación persistente. En la app de pasajero elige dos puntos distintos en una zona cubierta.
2. Con una tarifa sugerida de S/ 4.00, baja hasta S/ 3.20 y comprueba que el botón menos se desactive. Sube a S/ 3.70. En otra búsqueda comprueba que se pueda llegar a S/ 20.00.
3. Con un conductor cerca y otro a más de 5 km en línea recta del recojo, solicita el viaje. Solo el cercano debe recibir el aviso. Comprueba que el aviso se emita una vez por solicitud y que aparezcan las dos estimaciones. Repite en modo vibración, silencio y con la pantalla bloqueada.
4. Sitúa ambos conductores dentro del radio. Envía S/ 3.70 y S/ 4.20. Compara las tarjetas, deja vencer una y rechaza la otra. Debe volver la búsqueda. Repite y acepta una. El aviso de conductor en camino debe llegar después de confirmar la asignación. Comprueba el aviso de llegada.
5. Verifica que Desconectarme elimine la notificación persistente y retire las propuestas aún abiertas. Repite la solicitud y comprueba que el desconectado y el que ya tiene viaje no reciban el aviso.
6. Con un viaje iniciado, verifica GPS, cambio de red, bloqueo del teléfono y finalización. No manipules la pantalla al conducir. Anota modelo, versión Android, hora del evento, demora del aviso y configuración de batería. Oculta teléfonos, datos de pago y PIN en las capturas.

## Límites de esta compilación

Las APK consultan el servidor cada 5 segundos en la vista activa y el servicio Android espera 6 segundos entre consultas en segundo plano. Los avisos dependen del permiso y del canal Solicitudes y viajes. El sistema controla sonido, vibración y silencio. La ubicación de despacho solo se usa para filtrar solicitudes y no se guarda en una tabla de presencia. El viaje tiene su propio GPS opcional.

El filtro de 5 km se aplica a las solicitudes de esta APK. Los clientes anteriores y la web conservan su flujo de consulta. La distancia mostrada para cada tramo se aproxima multiplicando la distancia directa por 1.3. El tiempo supone 15 km/h. Los trazos verdes son referenciales.

No se usa Firebase. El servicio conserva el token solo en memoria. Al caducar la sesión, perder permisos o detener el proceso pueden cesar los avisos. Vuelve a abrir la aplicación y comprueba la conexión. La aceptación automática requiere tener abierta la vista de búsqueda. Antes de producción faltan mediciones en equipos reales, consumo de batería y datos, pruebas concurrentes, entrega push independiente del proceso y firma permanente.
