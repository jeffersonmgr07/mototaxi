# Acceso Google · piloto
1. En Google Auth Platform elige Mototaxi (`mototaxi-519122`) y usa **MotoDriver** como nombre visible. Configura nombre, contacto y audiencia de prueba. Añade únicamente las cuentas de ensayo. Usa los permisos de identidad, correo y perfil.
2. Crea un cliente OAuth de aplicación web. El origen de la web es `https://app.motodriver.lat`. El URI de redirección autorizado en Google es `https://efoymqtsceiouueiezxa.supabase.co/auth/v1/callback`.
3. En Supabase, Authentication → Providers → Google, guarda el ID y el secreto directamente en el panel y habilita el proveedor. No los envíes por chat ni al repositorio.
4. En Authentication → URL Configuration, una vez validados DNS y HTTPS, configura Site URL como `https://app.motodriver.lat` y autoriza los retornos siguientes, respetando la ruta completa.
   - https://app.motodriver.lat/piloto.html
   - pe.mototaxi.passenger://auth/callback
   - pe.mototaxi.driver://auth/callback
5. Prueba el retorno en el navegador de origen y cada APK. Comprueba cancelación, código rechazado y segunda entrada. La web es privada y puede requerir sesión previa en ChatGPT. No usar comodines para dominios externos.
6. Las APK usan OAuth web con PKCE en navegador externo. El cliente Android de Credential Manager y los App Links verificados requieren identificar dominio y firma estables antes de implementarlos. No registrar la firma temporal como identidad de producción.

[Guía de Supabase](https://supabase.com/docs/guides/auth/social-login/auth-google)

## Dominio de la prueba
Spaceship conserva los DNS. Asociar el subdominio app con la publicación privada de Sites y validar los registros CNAME y TXT que indique el panel. El repositorio jeffersonmgr07/mototaxi sigue como fuente. Ejecutar npm ci --ignore-scripts y npm test antes de sincronizar web/ con dist/ del sitio. Un push en main por sí solo no publica el sitio. No apuntar el mismo host a GitHub Pages.
Conservar el retorno https://mototaxi-pachacamac-piloto.magneticdragonfly378698.chatgpt.site/piloto.html mientras se valida el nuevo dominio. Los navegadores deberán volver a iniciar sesión en el nuevo origen. Las versiones Android existentes siguen usando los esquemas originales.
