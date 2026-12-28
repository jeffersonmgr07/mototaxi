# Mototaxi | Pachacámac
Prueba técnica cerrada en soles peruanos. Sin despacho, pagos ni documentos reales.

- [Demo local](web/index.html) conserva los cuatro módulos simulados y su almacenamiento local.
- [Interfaz conectada](web/piloto.html) usa Supabase Auth por correo y PostgreSQL. El acceso a viajes requiere una invitación interna. La sesión vive en memoria y se pierde al recargar.
- Desde la raíz ejecutar `python3 -m http.server 8000 --bind 127.0.0.1 --directory web` y abrir http://127.0.0.1:8000/piloto.html
- [Pruebas](TESTING.md) · [Configuración](DEPLOYMENT.md) · [Estado](PROJECT_STATUS.md) · [Continuidad](CONTINUITY.md)

Las migraciones versionadas ya se aplicaron al proyecto mototaxi. No repetir el instalador histórico de supabase/setup.
