# Llaves de acceso
La API de Supabase es experimental. La opción passkeys en src/auth.js está desactivada. El código web requiere HTTPS, PublicKeyCredential y passkeys_enabled en Auth. Incluye alta, inicio, lista y eliminación con confirmación. Conservar correo de recuperación y verificar una sesión reciente antes de activar para usuarios reales.
Definir primero un dominio permanente, RP ID correspondiente y lista exacta de orígenes. Probar registro, varios dispositivos, cancelación, revocación y fallback. Para Android nativo faltan Credential Manager y Digital Asset Links con identificador de aplicación y SHA-256 de la firma estable.
[Documentación oficial](https://supabase.com/docs/guides/auth/passkeys)
