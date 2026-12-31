# MotoDriver 0.10.0 · Bloque 2

La versión usa los paquetes del canal de ensayo 0.9.9, código Android 19 y firma temporal por compilación. Respalda los datos locales antes de desinstalar. El acceso a Mercado Pago usa dinero real y exige confirmación del importe. No se realizó ningún pago ni envío de mensajes en estas pruebas.

## Registro de entrega

La base fue eb98d2e. Los cambios están separados por área en 87f511c, 15f5f29, e63da4d, f601346, d7971ad, d0cc7ba, 5d7b571, fc8dbfa y 3594de0. La integración de Android pasó en [GitHub Actions](https://github.com/jeffersonmgr07/mototaxi/actions/runs/52936738982).

## Matriz de las 57 mejoras

Una prueba simulada cubre el comportamiento indicado en la última columna. La validación física de las APK sigue pendiente. Las filas con revisión de código no implican que se haya recorrido la pantalla en un teléfono.

| ID | Mejora | Estado | Evidencia y alcance |
|---|---|---|---|
| 028 | Foco táctil y de teclado | Implementado | Revisión de web/ui.js y city.css |
| 029 | Buscador de país y prefijo | Implementado | tests/mobile.py con sesión simulada y edición de perfil |
| 030 | Ancho y altura de celular | Implementado | Revisión de web/ui.js y city.css |
| 031 | Notificaciones tras direcciones | Implementado | Orden en web/city.js |
| 032 | Acciones en fila para pasajero | Implementado | Revisión de web/driver.js y city.css |
| 033 | Diálogos con franja y cierre | Implementado | Revisión de web/ui.js y city.css |
| 034 | Contacto de recuperación autorizado | Implementado | tests/care.mjs con DOM y respuestas simuladas |
| 035 | Etapas de objetos y confirmación | Implementado | tests/care.mjs con DOM y respuestas simuladas |
| 036 | Categorías e incidentes | Implementado | tests/care.mjs con DOM y respuestas simuladas |
| 037 | Contacto de emergencia y parentesco | Implementado | tests/care.mjs con DOM y respuestas simuladas |
| 038 | Selectores dinámicos | Implementado | tests/mobile.py con sesión simulada y edición de perfil |
| 039 | Orden del menú de conductor | Implementado | Orden en web/city.js |
| 040 | Acciones en fila para conductor | Implementado | Revisión de web/driver.js y city.css |
| 041 | Objetos encontrados e incidentes | Implementado | tests/care.mjs con DOM y respuestas simuladas |
| 042 | Tarjetas de ingresos | Implementado | Revisión de web/driver.js y city.css |
| 043 | Calendario de Lima y lunes | Implementado | tests/group-live.sql con reloj controlado, febrero bisiesto, domingo, lunes, cambio de año y 31 servicios |
| 044 | Acumulados con detalle paginado | Implementado | tests/group-live.sql con reloj controlado, febrero bisiesto, domingo, lunes, cambio de año y 31 servicios |
| 045 | Vencimiento y ayuda general | Implementado | tests/group-live.sql comprueba rechazo al cumplir 24 h. tests/block2.sql comprueba ayuda general |
| 046 | Permiso independiente de recuperación | Implementado | tests/care.mjs con DOM y respuestas simuladas |
| 047 | Perfil de lectura | Implementado | tests/mobile.py con sesión simulada y edición de perfil |
| 048 | Edición compacta | Implementado | tests/mobile.py con sesión simulada y edición de perfil |
| 049 | Edición y descarte | Implementado | tests/mobile.py con sesión simulada y edición de perfil |
| 050 | Foto y avatar | Implementado | Revisión de src/auth.js y web/index.html |
| 051 | Autorización de contacto | Implementado | Revisión de src/auth.js y web/index.html |
| 052 | Textos de perfil | Implementado | Revisión de src/auth.js y web/index.html |
| 053 | Alta y condiciones | Implementado | Revisión de src/auth.js y web/index.html |
| 054 | Revisión administrativa y WhatsApp opcional | Implementado | tests/block2.sql comprueba solicitud manual, sin mensajes externos |
| 055 | Estados y cambio de número | Implementado | tests/block2.sql comprueba solicitud manual, sin mensajes externos |
| 056 | Secciones independientes | Implementado | tests/mobile.py con sesión simulada y edición de perfil |
| 057 | Lectura de pagos | Implementado | tests/mobile.py con sesión simulada y edición de perfil |
| 058 | Guardado separado de Yape y Plin | Implementado | tests/mobile.py con sesión simulada y edición de perfil |
| 059 | Datos y avatar de unidad | Implementado | tests/block2.sql y tests/care.sql con Storage simulado. Falta validar subida real y correcciones |
| 060 | Pilotos sin expediente | Corregido en simulación | tests/block2.sql y tests/care.sql con Storage simulado. Falta validar subida real y correcciones |
| 061 | Propuesta directa con documentos | Implementado | tests/block2.sql y tests/care.sql con Storage simulado. Falta validar subida real y correcciones |
| 062 | Motivos de sustitución | Implementado | tests/block2.sql y tests/care.sql con Storage simulado. Falta validar subida real y correcciones |
| 063 | Revisión y notificación | Implementado | tests/block2.sql y tests/care.sql con Storage simulado. Falta validar subida real y correcciones |
| 064 | Disponibilidad aproximada | Pendiente de campo | tests/block2.sql comprueba pilotos sin expediente y ubicación vigente. Comprobar marcadores con tres equipos |
| 065 | Envío por proveedor | Integrado e inactivo | tests/phone.cjs y tests/block2.sql con envío simulado, reenvío limitado, intentos y vencimiento |
| 066 | Límites y validación del código | Integrado e inactivo | tests/phone.cjs y tests/block2.sql con envío simulado, reenvío limitado, intentos y vencimiento |
| 067 | Aceptación por precio y unidad | Implementado | tests/group-live.sql y web/market.js. La confirmación automática requiere la aplicación del pasajero activa. Falta carrera de dos sesiones reales |
| 068 | Segunda tarjeta y escala | Corregido en simulación | tests/mobile.py sin desborde a 320, 360, 390 y 430 px. Falta reproducir el zoom del dispositivo original |
| 069 | Bordes y separación | Implementado | web/market.js y web/city.css. Comprobar diseño en Android |
| 070 | Posición estable | Implementado | tests/group-live.sql verifica numeración en seguimiento |
| 071 | Modelo, placa y color | Implementado | web/market.js y web/city.css. Comprobar diseño en Android |
| 072 | Nombre, plazas y tarifa | Implementado | web/market.js y web/city.css. Comprobar diseño en Android |
| 073 | Contacto desplegable del grupo | Implementado | web/market.js y web/city.css. Comprobar diseño en Android |
| 074 | Cancelación individual | Implementado | web/market.js y web/city.css. Comprobar diseño en Android |
| 075 | Total y cancelación del grupo | Implementado | web/market.js y web/city.css. Comprobar diseño en Android |
| 076 | Seguimiento durante servicio | Pendiente de campo | android/TripGps.java y tests/group-live.sql con coordenadas simuladas. Falta segundo plano Android |
| 077 | Textos de pago | Implementado | web/market.js y web/city.css. Comprobar diseño en Android |
| 078 | Estado por unidad | Implementado | tests/mobile.py con GPS simulado. Estimación de distancia ajustada y velocidad media, sin tráfico real |
| 079 | Hora de llegada por unidad | Implementado | tests/mobile.py con GPS simulado. Estimación de distancia ajustada y velocidad media, sin tráfico real |
| 080 | Pago solo al iniciar | Implementado | tests/group-live.sql y tests/mobile.py distinguen aceptación, llegada e inicio por unidad |
| 081 | Hora de llegada individual | Implementado | tests/mobile.py con GPS simulado. Estimación de distancia ajustada y velocidad media, sin tráfico real |
| 082 | Enlace de tres horas | Conservado | tests/group-live.sql comprueba revocación y finalización. Falta prueba entre teléfonos a tres horas |
| 083 | Seguridad y sesión | Conservado | web/market.js, web/seguir.js y web/piloto.js. Falta marcador, revocación y reapertura física |
| 084 | Identificación al calificar | Implementado | tests/group-live.sql comprueba nombre sin teléfono. web/service.js muestra el destino por servicio |

## Supabase

Las migraciones incrementales de supabase/postgis se aplicaron una vez sobre la versión 0.9.9. Ninguna pendiente de este bloque. Los identificadores del servidor difieren de los prefijos de archivo.

| Archivo abreviado | Versión registrada | Cambio |
|---|---|---|
| 090000 | 20261231082455 | Mínimo temporal para conductores habilitados |
| 090500 | 20261231082746 | Excepción piloto limitada a dos unidades y un importe |
| 091000 | 20261231090425 | Pagos por etapa, soporte, vehículos, presencia, ingresos, grupos |
| 091500 | 20261231090429 | Preservación de pagos al editar datos |
| 092000 | 20261231090601 | Códigos de verificación y límites |
| 092500 | 20261231090747 | Ayuda general y revocación al cambiar de teléfono |
| 093000 | 20261231090950 | Revisión manual solicitada por el titular |

La excepción termina el 2 de enero de 2027 a las 00:00 de Lima. Para MDT001 y MDT002 solo se aceptan órdenes de 200 céntimos mientras esté vigente. Las demás cuentas piloto continúan bloqueadas. Los conductores regulares habilitados tienen un mínimo temporal de 200 céntimos. La creación de órdenes vuelve a su regla habitual al vencer. Las órdenes válidas previas conservan su conciliación en recarga-live. La interfaz muestra S/ 10 como mínimo habitual. No se verificó el procesamiento de una operación bancaria real.

La función verificar-celular valida la sesión antes de ejecutar operaciones. Solo la función de servidor puede consultar códigos. La activación opcional de Twilio requiere MD_OTP_ENABLED en yes, MD_TWILIO_SID, MD_TWILIO_TOKEN, MD_OTP_SECRET de alta entropía y al menos 32 caracteres, además de MD_SMS_FROM o MD_WA_FROM con MD_WA_TEMPLATE. El contacto manual por WhatsApp depende de MD_REVIEW_WHATSAPP. No guardar valores en el repositorio.

## Validación pendiente y reversión

Para R1 a R5 y R9 a R13 falta repetir en tres equipos con dos cuentas de conductor, permisos de GPS, pantalla apagada, pérdida y recuperación de señal, reconexión, propuestas simultáneas, enlace por unidad y calificaciones. R6 a R8 requieren además revisar el teclado real, documentos con Storage, PostGIS y permisos en dos sesiones. Las pruebas locales usan PGlite y Playwright con datos ficticios. La ejecución automatizada de Chrome está en GitHub Actions.

Si surge un problema, volver a dirigir las descargas al ensayo 0.9.9 y restaurar la interfaz desde eb98d2e con un commit revisado. Conservar las órdenes y los registros de soporte. Mantener las restricciones de pago y privacidad en servidor. Corregir el esquema con otra migración incremental y probar primero las funciones anteriores en una copia aislada. No reejecutar migraciones ni eliminar datos financieros. La desactivación de mensajería es independiente de la revisión administrativa.

## Evidencia reproducible

- [Pruebas de la rama de integración en Chrome y PostgreSQL simulado](https://github.com/jeffersonmgr07/mototaxi/actions/runs/53003072129)
- [Pruebas de la versión en main](https://github.com/jeffersonmgr07/mototaxi/actions/runs/53003268264)
- [Compilación, inspección de paquetes, firmas y descarga de comprobación](https://github.com/jeffersonmgr07/mototaxi/actions/runs/53003268277)
- [Escenarios de visualización simulados](../tests/mobile.py) y [comprobaciones de autorización, ingresos y pagos](../tests/group-live.sql)

Para repetir las pruebas de la versión, ejecutar en un entorno aislado con Node 22, Python, Playwright y Chrome.

```sh
npm ci --ignore-scripts
npm test
python tests/mobile.py
```

## Firma y archivos comprobados

Las dos APK corresponden a 3594de0. El certificado de ensayo tiene la huella SHA-256 `27ba8440c782544ba466c61e09cc46dabb2285a3bc49f2494ea3effddbee7eb5`. GitHub Actions descargó las dos APK y ambas pasaron la comprobación contra SHA256SUMS.txt.

| Archivo | SHA-256 |
|---|---|
| [Mototaxi-Conductor.apk](https://github.com/jeffersonmgr07/mototaxi/releases/download/piloto-v0.10.0-ensayo/Mototaxi-Conductor.apk) | `1e6e7dc391ce93ea3a4d6805c507654814aa375ba1dea1cac9b15650f1be4e66` |
| [Mototaxi-Pasajero.apk](https://github.com/jeffersonmgr07/mototaxi/releases/download/piloto-v0.10.0-ensayo/Mototaxi-Pasajero.apk) | `188a74754cbb216482ac4f7c08ef24fb82d5c9ccc6cb3d0df5e5be72923463ae` |
