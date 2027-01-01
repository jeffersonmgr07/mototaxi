# MotoDriver 0.10.2 · Yape

La app de conductor permite ingresar monto, celular peruano y código de aprobación de Yape en una sola pantalla. El botón Pagar solicita un token directamente a Mercado Pago. El código no se envía al servidor de MotoDriver. Para obtener el código se necesita la aplicación Yape.

## Operación

- La función recarga-live v7 se desplegó en Supabase con la clave pública de producción incorporada al preparar el archivo para despliegue. Antes de volver a desplegar desde el repositorio, configurar MP_PUBLIC_KEY en el entorno de la función con la clave pública de la misma aplicación de Mercado Pago. Mantener MP_ACCESS_TOKEN y MP_WEBHOOK_SECRET solo en el servidor.
- La versión 7 conserva la consulta de las recargas anteriores. Las órdenes automáticas usan la referencia de la recarga como clave de idempotencia. Ante un estado incierto, verificar la operación y revisar los movimientos de Yape antes de repetirla.
- No hay cambios de tarifas ni de mínimos. La excepción para los dos conductores piloto termina al finalizar el 1 de enero de 2027 en Lima.
- Las pruebas emplean respuestas simuladas. No se comprobó un débito real, la habilitación comercial de Yape ni la acreditación en un dispositivo físico.
- Ambas aplicaciones usan firma temporal. Guardar datos locales antes de desinstalar versiones anteriores.

## Verificación

[Compilación Android](https://github.com/jeffersonmgr07/mototaxi/actions/runs/53062379859) · [Pruebas](https://github.com/jeffersonmgr07/mototaxi/actions/runs/53062379808)

- [Mototaxi-Conductor.apk](https://github.com/jeffersonmgr07/mototaxi/releases/download/piloto-v0.10.2-ensayo/Mototaxi-Conductor.apk) · SHA-256 `b6c9490c80d48af3ac250e5693d11ce5dce29a1143144d188187970a025072dc`
- [Mototaxi-Pasajero.apk](https://github.com/jeffersonmgr07/mototaxi/releases/download/piloto-v0.10.2-ensayo/Mototaxi-Pasajero.apk) · SHA-256 `4933a63d73e9194277f47de51950fc1ac72486de76ec0190ead6956ba40752c8`
