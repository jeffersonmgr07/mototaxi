# Android 0.4
La acción Android pilot instala Node 22 y JDK 17, compila la web y ejecuta android/build.sh con SDK, aapt, d8, zipalign y apksigner. Se distribuyen dos WebViews de ensayo, pe.mototaxi.piloto.passenger y pe.mototaxi.piloto.driver, para Android 8+ con WebView actualizado. OAuth usa navegador externo y esquema de retorno por aplicación. Comprobar en equipos reales.
La versión de prueba usa una clave temporal y permite instalación manual. Si existe 0.3, el cambio de firma requiere desinstalarla y puede borrar el estado local. No hacerlo sin preservar los datos que se necesiten. No existe firma estable para actualizaciones. La próxima entrega debe cambiar tag y versión, y configurar firma protegida mediante secretos del propietario antes de distribuir builds actualizables.
### Mototaxi-Conductor.apk
sha1 Fingerprint=EA:09:EF:9A:55:2E:C8:67:D7:5B:61:83:32:95:DC:03:48:C1:5D:32
sha256 Fingerprint=F0:D7:37:85:53:D2:E5:CF:9C:AE:2C:E3:A8:6E:F9:3F:27:B6:4B:B9:05:FB:DE:26:2B:87:D0:E5:22:27:33:48
### Mototaxi-Pasajero.apk
sha1 Fingerprint=EA:09:EF:9A:55:2E:C8:67:D7:5B:61:83:32:95:DC:03:48:C1:5D:32
sha256 Fingerprint=F0:D7:37:85:53:D2:E5:CF:9C:AE:2C:E3:A8:6E:F9:3F:27:B6:4B:B9:05:FB:DE:26:2B:87:D0:E5:22:27:33:48
