# MotoDriver 0.9 | Guía de ensayo

## Prueba desde el navegador

Usa dos cuentas distintas en [MotoDriver](https://app.motodriver.lat/). Confirma sus correos, completa los perfiles y usa datos de ensayo. Las cuentas autorizadas como conductores reciben una unidad sintética de tres plazas durante 90 días al completar el perfil. La habilitación técnica no acredita identidad ni permisos de circulación. No cobrar, transferir ni transportar personas.

1. En la segunda cuenta abre **Modo conductor → Buscar solicitudes**. Mantén visible la pestaña.
2. En la primera busca **Girón Comercio**, selecciona la calle y ajusta el destino. Pulsa **Solicitar**, revisa la oferta por unidad y confirma con **Solicitar**. Si faltaba el perfil, guárdalo para recuperar la selección.
3. Envía una propuesta como conductor antes del cierre y confírmala como pasajero. Comprueba que no se ofrezca la misma cuenta a sí misma.
4. Prueba **Compartir GPS**. La llegada aproximada usa distancia directa multiplicada por 1,3 y velocidad supuesta de 15 km/h. El servidor oculta muestras de más de 45 segundos. No incluye tráfico ni rutas por calles.
5. Cancela como conductor antes del inicio. En una solicitud individual comprueba que se libere la comisión y vuelva a abrirse la búsqueda. Usa un tercer usuario autorizado para proponer el reemplazo. La aceptación sigue siendo del pasajero. Si quedan otras unidades activas no se repone el cupo parcial.
6. Repite con cuatro pasajeros y dos conductores. Confirma ambos, marca las llegadas, valida cada PIN y finaliza. Revisa que cada comisión se liquide una sola vez y que desaparezca la posición al finalizar.

## Firma de Android en Windows

En un equipo de confianza con JDK 17, GitHub CLI y el repositorio actualizado, abre PowerShell en la raíz. Si la firma ya existe, recupérala de la copia de seguridad. No generes otra.

```powershell
gh auth login
.\android\activar-firma.ps1
```

Usa una contraseña larga, aleatoria y exclusiva en caracteres ASCII. El script crea el archivo MotoDriver-firma.p12 en tu carpeta de usuario, guarda dos secretos de Actions y solicita la ejecución manual de Android pilot en main. Guarda una copia cifrada fuera del equipo y conserva la contraseña aparte. No publiques el archivo ni envíes claves por chat. Restringe escrituras en main y revisa los cambios de workflows antes de firmar. Si ambos secretos ya existen ejecuta Android pilot desde Actions en main. No sobrescribas una versión publicada. Para futuras versiones incrementa versionCode, versionName y etiqueta de publicación, manteniendo el certificado y los identificadores.

El centro de descargas consulta la publicación al abrir. Si GitHub limita la consulta usa [Releases](https://github.com/jeffersonmgr07/mototaxi/releases). Las versiones hasta 0.8 usaban otra firma. Desinstalarlas borra datos locales. En 0.9 compara el certificado con la clave guardada mediante keytool y apksigner verify --print-certs.

## Pruebas antes de distribuir

- Repetición local con Node 22 en Linux o Git Bash. Ejecuta `npm ci --ignore-scripts` y `MOTO_CYCLES=100 npm test`. PGlite simula la resolución territorial. El percentil mide el ciclo local, sin red.
- En una instancia de ensayo separada con PostGIS ejecuta tests/territory.sql y valida calles de frontera, ida y vuelta y zonas cerradas. Registra únicamente referencias revisadas. En Panel de operaciones → Zonas y tarifas dibuja tres o más puntos, ajusta los vértices y exporta GeoJSON. Guarda primero con cobertura desactivada. La primera activación restringe el servicio. Calibra antes todas las rutas de ida y regreso. Acceso y retorno describen la zona, el recargo explícito sí afecta el precio.
- Carga en ensayo aislado con cuentas sintéticas. Ejecuta 5, 15 y 30 parejas durante diez minutos por escala. Publica, oferta, confirma y cancela o finaliza. Registra p95 por operación, errores y bloqueos. Detén la prueba ante dobles reservas, datos cruzados, cobros repetidos o saldos incorrectos. Comprueba las carreras por un mismo conductor desde dos cuentas y la recuperación al perder conexión. No uses el buscador público para generar carga.
- Privacidad. Una tercera cuenta no debe ver contacto, PIN ni ubicación. Comprueba revocación de acceso al cierre, rechazo de usuarios suspendidos y consola protegida con MFA. Las cuentas de ensayo pueden publicar rutas. Usa puntos públicos.
- GPS Android. Con viaje aceptado usa Compartir GPS y luego Mantener GPS con pantalla bloqueada. Concede ubicación precisa y notificaciones, repite la activación si aparece el permiso. Comprueba el aviso persistente y la actualización desde otro móvil con la pantalla bloqueada durante 10 minutos. Prueba Detener, pérdida de señal y cierre del viaje. El servicio termina tras 30 minutos, error de envío o cierre de la tarea. Una última posición puede permanecer visible hasta 45 segundos. El aviso local no sustituye las notificaciones push de nuevas solicitudes.
- Tarifas. La consola compara la referencia con el importe pactado de servicios terminados de los últimos 30 días. Los umbrales iniciales de 30 servicios y S/ 0,50 solo priorizan revisiones. Antes de aprender de viajes reales separa los ensayos, registra distancia agregada y duración con consentimiento, compara mediana por ruta, sentido y franja horaria, revisa atípicos y valida en recorridos reservados para evaluación. Hoy solo se guarda la última posición durante el servicio. No se reajustan precios automáticamente.
