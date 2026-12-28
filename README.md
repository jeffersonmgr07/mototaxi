# MotoDriver · Pachacámac · 0.4
Piloto de ensayo. Sin pagos, documentos personales ni despacho comercial.

Dominio previsto `app.motodriver.lat` pendiente de validar DNS y TLS. Identificadores técnicos y versiones anteriores conservan mototaxi. [Configuración](docs/GOOGLE_OAUTH_SETUP.md)

[Web privada](https://mototaxi-pachacamac-piloto.magneticdragonfly378698.chatgpt.site) · [Descargar APK 0.4 y comprobar SHA-256](https://github.com/jeffersonmgr07/mototaxi/releases/tag/piloto-v0.4) · [Estado](PROJECT_STATUS.md)

Elige el rol y prueba la demo sin cuenta. La demo es local. Para el modo conectado se requiere confirmar correo y completar el perfil. Las invitaciones y aprobaciones de conductores corresponden al operador. Google requiere configuración y las llaves de acceso están desactivadas. La selección de rol no otorga permisos.

## Desarrollo
Con Node 22 ejecutar npm ci --ignore-scripts, npm test y python3 -m http.server 8000 --bind 127.0.0.1 --directory web. Abrir http://127.0.0.1:8000 y configurar el retorno de desarrollo solo en el entorno correspondiente. No abrir con file://. El paquete web/session.js se genera al compilar.

## Guías
[Autenticación](docs/AUTHENTICATION.md) · [Google](docs/GOOGLE_OAUTH_SETUP.md) · [Supabase](docs/SUPABASE_SETUP.md) · [Passkeys](docs/PASSKEYS.md) · [Biometría](docs/BIOMETRIC_AUTH.md) · [Android](docs/ANDROID_BUILD.md) · [Seguridad](docs/SECURITY.md) · [Pruebas](docs/TESTING.md) · [Despliegue](docs/DEPLOYMENT.md)
