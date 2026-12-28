# Mototaxi | Pachacámac
Prueba técnica cerrada en soles peruanos. Sin despacho, pagos ni documentos reales.

- [Demo local](web/demo.html) conserva los cuatro módulos simulados y su almacenamiento local.
- [Interfaz conectada](web/piloto.html) usa Supabase Auth por celular y PostgreSQL. El acceso a viajes requiere una invitación interna. La sesión vive en memoria y se pierde al recargar.
- Desde la raíz ejecutar `python3 -m http.server 8000 --bind 127.0.0.1 --directory web` y abrir http://127.0.0.1:8000/piloto.html
- [Pruebas](TESTING.md) · [Configuración](DEPLOYMENT.md) · [Estado](PROJECT_STATUS.md) · [Continuidad](CONTINUITY.md)

Las migraciones versionadas ya se aplicaron al proyecto mototaxi. No repetir el instalador histórico de supabase/setup.

## Versión 0.3 de prueba
[Web privada](https://mototaxi-pachacamac-piloto.magneticdragonfly378698.chatgpt.site) · [APK y SHA256](https://github.com/jeffersonmgr07/mototaxi/releases/tag/piloto-v0.3)
Android 8+ con WebView actualizado. Dos identificadores de prueba y misma interfaz web embebida, cada uno con su rol inicial. Sin funciones nativas de GPS ni avisos en segundo plano. El modo demo guarda los cambios en cada instalación y no sincroniza dos teléfonos. La firma temporal se descarta tras la compilación. La siguiente versión puede requerir desinstalar y perder el estado local. Definir firma estable privada antes de ampliar la distribución.

Supabase requiere un número móvil peruano al crear usuarios. El acceso a viajes comprueba phone_confirmed_at y membresía en moto.testers. El operador debe configurar Phone en Auth con un proveedor SMS, desactivar Email en el panel, limitar envíos y comprobar dos números controlados. Aún no se envían códigos. No insertar cuentas reales con SQL. El modo demo nunca entrega tokens ni autoriza viajes reales.
