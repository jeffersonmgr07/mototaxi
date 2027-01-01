# MotoDriver 0.10.4

## Operación web

En la versión web, iniciar sesión con la cuenta administrativa y entrar al menú Panel de operaciones. Si se solicita un segundo factor, abrir Vincular autenticador en Seguridad, escanear el QR en una aplicación TOTP y pulsar Validar segundo factor con el código vigente. Volver al panel si se muestra el mapa. Mantener el QR y los códigos en privado.

El tablero se actualiza al abrir y al pulsar Actualizar. Presenta vehículos habilitados con posición reciente y sin viaje activo, unidades en servicio, servicios completados, comisiones, recargas acreditadas, casos pendientes, expedientes y solicitudes de revisión de celular. Los importes incluyen la actividad piloto. Se usa el día de Lima y la última actualización de las carreras completadas. Las recargas suman el importe pagado antes de bonos. Las cifras son operativas.

En Mapa de pasajeros ajustar el radio visible de 1 a 10 km y el intervalo entre 10 y 60 segundos. No cambia el alcance de asignación. El servidor comprueba perfil administrativo, segundo factor, valores anteriores y rangos. Registra actor, hora y valores anteriores y nuevos. Si hubo una edición concurrente, actualizar antes de guardar. Para deshacer, seleccionar los valores anteriores. Se conservó la configuración de 3 km y 20 s.

## Conexión

- La APK solicita a Android reentregar la última orden del servicio en caso de terminación recuperable. El reinicio depende del sistema. El servicio valida la identidad de la sesión almacenada antes de enviar datos. No se programa un arranque después de reiniciar el teléfono.
- En segundo plano, los servicios comparten el almacenamiento protegido de la aplicación y coordinan las renovaciones. Al recuperar red vuelven a consultar pedidos. La vista se actualiza al volver a primer plano.
- El GPS de disponibilidad pide posiciones cada 8 segundos. Las actualizaciones normales de presencia tienen un intervalo mínimo de 15 segundos, sujeto al ciclo de consulta, red y señal. No se simulan posiciones al perder el GPS. Si se consulta una oferta abierta, la presencia puede actualizarse con más frecuencia.
- Si la posición pierde vigencia, revisar ubicación precisa, datos, notificaciones y restricciones de batería. Cerrar sesión o desconectarse detiene la búsqueda. Un viaje activo conserva su seguimiento independiente.

## Seguridad y validación

Migración motodriver_operations. Funciones privilegiadas en esquema privado y puntos de entrada públicos con privilegios de invocador. Se verificaron rechazo de usuario sin rol, acceso de administrador con MFA en pruebas aisladas, enlace inválido sin datos y denegación de permisos anónimos en producción. Los diagnósticos de Supabase conservan el aviso de contraseñas filtradas en Free y avisos informativos por políticas de tablas privadas. No se abrió acceso directo a tablas.

[Compilación de Android](https://github.com/jeffersonmgr07/mototaxi/actions/runs/53121761505) · [Pruebas de base de datos y navegador](https://github.com/jeffersonmgr07/mototaxi/actions/runs/53121761588)

### Prueba pendiente en equipos físicos

1. Conectar dos conductores. Bloquear un teléfono durante al menos un ciclo de vencimiento de sesión y comprobar que recibe nuevas solicitudes. Verificar el otro con la app abierta.
2. Desactivar datos durante un minuto y recuperarlos. Comprobar el aviso, la recuperación sin pulsar ubicación y el retorno de pedidos.
3. Desactivar y recuperar la ubicación. Verificar advertencias, retorno de señal y actualización al desbloquear.
4. Comparar la recuperación tras cierre del proceso por Android con la desconexión voluntaria. Comprobar que después de desconectarse o salir de la cuenta no vuelve a anunciar disponibilidad.
5. Tras iniciar y finalizar un viaje, comprobar que el seguimiento se detiene y que se puede volver a recibir pedidos.

Firma temporal. Respaldar datos locales antes de desinstalar una edición anterior.

- [Mototaxi-Conductor.apk](https://github.com/jeffersonmgr07/mototaxi/releases/download/piloto-v0.10.4-ensayo/Mototaxi-Conductor.apk) · SHA-256 `d2a224ae63c75ee7255316edd8aa09e018865299241de0c928cd9e317e8c674d`
- [Mototaxi-Pasajero.apk](https://github.com/jeffersonmgr07/mototaxi/releases/download/piloto-v0.10.4-ensayo/Mototaxi-Pasajero.apk) · SHA-256 `424563eba372d038f09ae3e43c4203459a188058db2b04de80e6a8bf7ba87328`
