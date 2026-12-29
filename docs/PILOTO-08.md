# MotoDriver 0.8 · Prueba de despacho

[Descargas](https://app.motodriver.lat/descargas/) · [Versión Android](https://github.com/jeffersonmgr07/mototaxi/releases/tag/piloto-v0.8)

Las APK contienen el cliente web de prueba para cada rol. Firma temporal. El panel de administración es exclusivo de la web con segundo factor. Las migraciones market y calibration de supabase/postgis se aplican tras fleet. El proyecto piloto ya las tiene. No hay cobros reales.

## Ensayo con tres equipos

1. Invitar una cuenta de pasajero y dos conductores de prueba aprobados con placas distintas, verificación de flota, saldo simulado y dos plazas por unidad. Usar identidades ficticias. Las versiones antiguas siguen teniendo el flujo por código, pero para esta prueba usar 0.8 en todos los equipos.
2. Desde el mapa, elegir dos puntos distintos en Lima, cuatro personas y Elegir mi oferta. Sin zonas activas se usa la referencia de ensayo de S/ 3 por unidad. Con zonas activas hace falta matriz de ida verificada. El precio se negocia por unidad en incrementos de S/ 0.50. La tarifa de ensayo nunca baja de S/ 3.
3. En ambos equipos conductores, abrir Conducir en la prueba → Buscar solicitudes. Se muestran puntos aproximados hasta confirmar. Proponer S/ 3.50 y S/ 4.00. El pasajero debe ver S/ 7.50 en total, cuatro plazas y dos propuestas. Cambiar una antes de confirmar y comprobar que la anterior queda invalidada.
4. Seleccionar ambas propuestas vigentes. Si expiran, renovar la búsqueda y repetir. Verificar dos identificadores, PIN y placas. Confirmar que no haya otros viajes activos para los conductores. Cancelar una unidad después de confirmar cancela solo esa unidad. La reasignación automática aún no está disponible.
5. En cada conductor activar Compartir GPS y permitir ubicación precisa. Mantener la app visible. El pasajero abre Solicitudes y seguimiento. Comprobar posición y hora en cada unidad. El servidor solo muestra la última posición reciente durante el viaje. Se oculta tras 45 segundos sin actualización y se borra al terminar o cancelar. No se almacena la trayectoria. Distancias en línea recta, sin ETA vehicular. La vista actualiza cada cinco segundos y el envío intenta espaciarse a cuatro segundos en movimiento y quince en reposo, sujeto al GPS del dispositivo.
6. Marcar llegada, validar cada PIN, iniciar y finalizar. Revisar las retenciones simuladas, las calificaciones y el panel. Repetir con cancelaciones, señal intermitente y pantalla bloqueada. Las pruebas de campo, carga y concurrencia con conexiones independientes siguen pendientes.

## Calibración

En Revisión del piloto → Calibración de rutas, elegir Lima, Pachacámac o Manchay. Registrar referencias de campo con igual origen y llegada por sentido, fecha, fuente, precio y kilómetros medidos. Con tres o más muestras, el panel muestra la mediana redondeada hacia arriba al siguiente múltiplo de S/ 0.50. Es una sugerencia para revisión. Las ocho referencias preliminares del propietario están separadas.

En Zonas y tarifas, buscar el sector, revisar sus límites, trazar polígonos y registrar corredores comprobados por sentido. Verificar restricciones, flota y cobertura antes de activar. No usar la distancia recta como distancia de cobro. Inteligencia tarifaria muestra 30 días de búsquedas de prueba, asignaciones, servicios terminados y diferencia media con el precio de referencia. No reajusta tarifas automáticamente.

## Publicación y límites

La ruta /descargas/ permite seleccionar 0.6, 0.7 y 0.8. Se preparó la redirección desde el host descargas.motodriver.lat. Para habilitarlo asociarlo al proyecto motodriver en Cloudflare Pages y apuntar el CNAME descargas al destino indicado por Pages en Spaceship. Verificar SSL y ambas descargas. Conservar el registro app.

Antes del lanzamiento público faltan validación de rutas, operaciones reales de campo, GPS de fondo con consentimiento y notificación, recuperación de señal, firma permanente de Android, pruebas de seguridad y carga, revisión de privacidad, soporte y respuesta ante incidencias. Los números y pagos del piloto son de ensayo.
