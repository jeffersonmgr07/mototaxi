# Moto Driver · Control de salida 0.9.7

El APK de ensayo permite validar el flujo. Usa datos ficticios para los simulacros. No mezcles expedientes o pagos ficticios con el entorno definitivo. Marca cada punto con fecha, modelo del teléfono, Android, resultado y, si hay una falla, el paso exacto. No incluyas contraseñas, documentos, teléfonos, enlaces activos ni claves en este archivo.

## 1. Acceso y alta

- [ ] Crear una cuenta nueva desde Conductor Moto Driver con correo y contraseña de al menos 12 caracteres. Usar un correo fuera de la lista de prueba. Confirmar el correo, volver a iniciar sesión y verificar la recuperación de acceso.
- [ ] Completar el perfil y el expediente con placa, datos del vehículo, identificación, licencia, foto personal, foto de la unidad, seguro y permiso. Verificar que un expediente pendiente no reciba carreras.
- [ ] Abrir [Moto Driver web](https://app.motodriver.lat/) con otra cuenta administradora. En Menú → Panel de operaciones, validar el segundo factor. Buscar por nombre o estado. Revisar cada documento con su enlace temporal. Solicitar una corrección, reenviar, validar el teléfono de forma independiente y aprobar con motivo y vencimiento solo si procede.
- [ ] En Vehículos y permisos, seleccionar placa aprobada, modelo, plazas y zonas. Marcar Vehículo habilitado y guardar verificación. Volver a entrar como conductor. Reclamar el bono una vez. Comprobar que no se duplique al reiniciar.
- [ ] Registrar otro correo como pasajero. Confirmar correo, iniciar sesión y guardar perfil. Verificar que iniciar sesión en otro dispositivo deje fuera al anterior. Repetir en conductor fuera de viaje.
- [ ] En ambas apps abrir Mi perfil, autorizar de nuevo el uso del celular durante el viaje y guardar. Comprobar también el caso sin consentimiento.

## 2. Trayecto individual

- [ ] Con dos celulares, conectar conductor con permisos de GPS y notificaciones. Solicitar un viaje dentro de 10 km. Repetir fuera de cobertura y desconectado. Verificar que solo se avise al conductor elegible.
- [ ] Probar con aplicación abierta, minimizada y pantalla bloqueada. Registrar latencia, sonido y vibración con volumen normal y silencio. El cierre forzado no equivale a minimizar.
- [ ] Comprobar búsqueda de 120 segundos, ofertas de 15 segundos, rechazo, aumento de precio, nueva alerta y aceptación manual. Repetir con aceptación automática a tarifa coincidente.
- [ ] Confirmar chat, llamada y WhatsApp en ambos sentidos. Marcar llegada, comprobar los 3 minutos de abordaje y Ya voy. Iniciar viaje y comprobar posición en movimiento y tiempo estimado frente al real.
- [ ] Compartir enlace con un navegador diferente. Verificar movimiento, pérdida de señal, revocación y cierre al terminar. El enlace es privado para quien lo recibe. No publicarlo.
- [ ] Finalizar y valorar. Verificar regreso al mapa, historial, saldo, comisión y ocultación de contacto. Repetir cancelación antes de partir.

## 3. Dos y tres unidades

- [ ] Usar tres conductores distintos, cada uno con tres plazas habilitadas y un teléfono. Solicitar cinco pasajeros, recibir y seleccionar dos ofertas vigentes. Confirmar 3 + 2 plazas. Con ocho, repetir con tres ofertas y comprobar 3 + 3 + 2 plazas. La solicitud se anuncia a los elegibles cercanos, no se limita al número final de unidades.
- [ ] Acordar salir juntos. Comprobar que cada desplegable muestre su conductor, tarifa, contacto y datos de pago. El solicitante espera a la última unidad. Identificar quién se hará cargo de cada pago. La tarifa se paga por unidad al final.
- [ ] Terminar una unidad primero, confirmar que las demás siguen visibles. Cancelar una antes del recojo en otra prueba y verificar el tratamiento del grupo. Verificar el historial y comisiones de cada conductor.

## 4. Producción

- [ ] Retirar accesos sintéticos y separar saldos de prueba. Revisar textos y consentimiento para datos y pagos reales. Configurar firma Android permanente y canal de publicación. Confirmar respaldo y reversión.
- [ ] Configurar Checkout Pro de Perú con credenciales y Webhooks de producción para Pagos. Guardar MP_ACCESS_TOKEN y MP_WEBHOOK_SECRET solo en los secretos del servidor. Usar https://efoymqtsceiouueiezxa.supabase.co/functions/v1/recarga-live como receptor.
- [ ] Usar un conductor con expediente aprobado y unidad habilitada fuera de la flota ficticia. Con autorización del titular, hacer una sola recarga de S/ 10 en el canal definitivo. En el checkout del proveedor comprobar comercio, importe y medios disponibles antes de pagar. Si está pendiente, verificar el estado sin repetir la compra.
- [ ] Comparar el pago aprobado del proveedor con la orden, el saldo previo y el movimiento de recarga. Comprobar que reenviar la notificación y pulsar Verificar recarga no dupliquen el abono. Verificar el tratamiento de rechazos, reembolsos y contracargos antes de abrir al público.
