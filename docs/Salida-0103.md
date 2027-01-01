# MotoDriver 0.10.3

- El botón Aceptar usa una sola capa de color de altura completa. El ancho sigue el vencimiento de la oferta.
- La pantalla de valoración recorre las carreras pendientes del rol actual. Cada envío usa el identificador de esa carrera. Omitir avanza a la siguiente sin generar calificación.
- Al conectarse, el conductor inicia la escucha de ubicación. La búsqueda usa posiciones recientes con precisión de hasta 150 metros. Si faltan posiciones, vuelve a solicitar GPS y puede aprovechar una ubicación reciente del servicio Android. Se detiene la escucha de pedidos al desconectarse. El seguimiento del viaje activo se gestiona aparte.
- Las combinaciones de colores de mapa se mantienen durante el día. La preferencia N usa negro o blanco. Las coincidencias se resuelven dentro de la misma paleta. El color de mapa no sustituye a la placa ni al color real del vehículo.
- Al acreditarse una recarga aparece el check con Continuar. Una operación sin confirmar conserva Verificar recarga. Se mantiene recarga-live v7 sin cambios.

## Comprobaciones

[Pruebas de la app](https://github.com/jeffersonmgr07/mototaxi/actions/runs/53070775827) y [compilación Android](https://github.com/jeffersonmgr07/mototaxi/actions/runs/53070775832). Las pruebas de Chrome usan datos simulados. Falta comprobar en los equipos de campo la recepción de solicitudes con pantalla bloqueada y gestión de batería del fabricante. Los cambios requieren actualizar ambas APK. La firma temporal obliga a respaldar los datos locales y desinstalar la versión anterior.

- [Mototaxi-Conductor.apk](https://github.com/jeffersonmgr07/mototaxi/releases/download/piloto-v0.10.3-ensayo/Mototaxi-Conductor.apk) · SHA-256 `4e2725098ee6a0134715aa5ca1e8e6c0769b917d1a82ced0fd974fce4ec7f81a`
- [Mototaxi-Pasajero.apk](https://github.com/jeffersonmgr07/mototaxi/releases/download/piloto-v0.10.3-ensayo/Mototaxi-Pasajero.apk) · SHA-256 `0f2c16cb17b144a50132cf4d99ee14525f007e8ac2fa8b20b6e8b8a500f48b49`
