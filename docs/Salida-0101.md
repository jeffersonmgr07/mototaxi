# MotoDriver 0.10.1 · Mapa, espera y recargas

## Alcance de la publicación

Se conserva el canal de ensayo y el paquete de cada rol. Código Android 20. La firma temporal se vuelve a generar al compilar. Guardar cualquier dato exclusivamente local antes de desinstalar la versión anterior.

- Mapa de pasajeros. Se separan visualmente los vehículos próximos al mismo punto y al marcador de recojo. Los desplazamientos en pantalla no modifican las coordenadas del viaje. La ubicación antes de asignar sigue siendo aproximada. El color del ícono es ilustrativo y puede variar por día. No indica el color real de la unidad. Para identificarla, comprobar nombre, placa y datos del vehículo.
- GPS. Se conserva el zoom manual ante nuevas coordenadas. La selección de punto deja el mapa completo con Volver y Confirmar punto. Los íconos miden 51 px en disponibilidad y 66 px en seguimiento. Las fotos personales quedan fuera de los mapas.
- Android. La actividad conserva el WebView al rotar. Con la aplicación visible se omiten los avisos del sistema y se conserva el estado en pantalla. Con la aplicación en segundo plano, los conductores disponibles renuevan la presencia solo con GPS reciente.
- Viajes. El avance del plazo va en una línea bajo Aceptar. El reloj de cada unidad usa el vencimiento de embarque del servidor. Ya voy no reinicia la espera. Las advertencias después de cero son informativas y desaparecen al iniciar. No se añadieron cargos.
- Tarifas. En Administración, Zonas y tarifas, elegir Quebrada Verde, Pachacámac para probar S/ 5, S/ 5.50 o S/ 6 y ver el límite inferior del 80 %. Estas opciones no modifican las tarifas activas. Dibujar y revisar los polígonos de origen y destino antes de activar cobertura. Verificar ambos sentidos y la flota habilitada.

## Recargas

Los intentos de S/ 2 examinados generaron registros internos sin vínculo del proveedor. Los errores 502 previos no contenían el motivo específico. La nueva app solicita una preferencia de Checkout Pro y valida la redirección de Mercado Pago. No restringe los medios a tarjetas. El proveedor decide qué medios se ofrecen para la operación. La versión anterior conserva la consulta de órdenes previas.

La aplicación comprueba el pago al regresar a la pantalla y permite verificar manualmente. El servidor vuelve a consultar a Mercado Pago y valida titular del cobro, orden comercial, preferencia, referencia, moneda, importe, aprobación y reembolsos. El abono se registra una sola vez. Los webhooks requieren firma válida. No se almacenan credenciales en la app y no hay rutas de diagnóstico públicas.

Se mantienen los importes y vencimientos de 0.10.0. Revisar el estado antes de repetir cualquier pago. La creación de una preferencia no implica pago ni acreditación.

## Evidencia y límites

- Supabase registró motodriver_map_icons como 20261231182630 y motodriver_checkout_preferences como 20261231182833. La función recarga-live se actualizó a la versión 6. Solo la función de servidor puede vincular y acreditar preferencias.
- [Compilación de integración](https://github.com/jeffersonmgr07/mototaxi/actions/runs/53017368591) y [pruebas de integración](https://github.com/jeffersonmgr07/mototaxi/actions/runs/53017506464).
- Playwright con datos simulados comprueba dos motos con coordenadas coincidentes, zoom después de recibir GPS, selección en mapa completo, segunda oferta a 320, 360, 390 y 430 px, aviso negativo en ambos roles y desaparición al iniciar. Se simula un rechazo de S/ 10 seguido de una recarga autorizada de S/ 2.
- PGlite prueba permisos, conciliación e idempotencia. Las respuestas de Mercado Pago se simularon en tests/live.cjs. Falta una transacción aprobada real y comprobar Android en campo, incluyendo GPS, rotación, permisos, sonido y retorno del navegador.
- Si se requiere revertir la aplicación, volver a publicar los enlaces de 0.10.0 y preservar la conciliación de preferencias ya emitidas. No borrar órdenes ni revertir movimientos contables.

## Descargas verificadas

[Compilación y comprobación de firmas y descargas](https://github.com/jeffersonmgr07/mototaxi/actions/runs/53017785895) y [pruebas de la rama principal](https://github.com/jeffersonmgr07/mototaxi/actions/runs/53017785859). Ambas APK se descargaron de nuevo y coincidieron con las sumas SHA-256.

- [Mototaxi-Conductor.apk](https://github.com/jeffersonmgr07/mototaxi/releases/download/piloto-v0.10.1-ensayo/Mototaxi-Conductor.apk) · 244256 bytes · `28ce642e61057235cf3f8494051e57caa52c872b6008b6945f3c5ae394da3909`
- [Mototaxi-Pasajero.apk](https://github.com/jeffersonmgr07/mototaxi/releases/download/piloto-v0.10.1-ensayo/Mototaxi-Pasajero.apk) · 240160 bytes · `37bd0d789b967a02d8ce2e88f2c132aa8f525c10b959739c398862cb10714553`
