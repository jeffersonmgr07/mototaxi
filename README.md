# Mototaxi | Pachacámac

MVP con presupuesto tecnológico inicial S/0. Proyecto independiente de Pacha Eats.

## Vista inicial
Abrir web/index.html. Prototipo local con cuatro módulos y simulación de viajes, PIN, recargas y comisión del 10%. No usar datos reales. No es una plataforma de producción. El prototipo no está conectado a Supabase.

## Backend manual
Ejecutar supabase/setup/01_profiles.sql exclusivamente en el nuevo proyecto Mototaxi (organización mototaxi), una sola vez, desde SQL Editor. No ejecutar en Pacha Eats. La tabla profiles utiliza permisos por columna y RLS. Cada usuario podrá crear y leer su propio perfil de pasajero y editar su nombre, pero no su rol. La creación automática de perfiles, autenticación de interfaz y elevación administrativa segura están pendientes. No se ha ejecutado el SQL ni probado contra la base remota.

Verificar que rowsecurity sea true, existan tres políticas y que las tres comprobaciones de permisos sean false. Después realizar pruebas de aislamiento con cuentas ficticias.

## Publicación gratuita
Cloudflare Pages: importar este repositorio, rama main, framework None, sin build, directorio de salida web. Mantener plan gratuito; verificar URL asignada tras el despliegue. El repo actualmente es público: no subir contraseñas, secret keys, service_role ni datos personales. Se puede cambiar a privado en Settings > General > Danger Zone si se desea.

## Estado 2026-12-12
- GitHub: repositorio creado y prototipo importado.
- Supabase Mototaxi: proyecto creado por el propietario; sin conexión de administración desde ChatGPT.
- Fase 1: SQL inicial preparado, aplicación y pruebas pendientes.
- Fases restantes: simulaciones o pendientes; sin operación comercial.
- Reglas: recarga mínima S/10; comisión estándar 10%; promocional 5% configurable; pago directo al conductor.
- No cambiar ni desconectar Pacha Eats. Para integración usar solo URL y publishable key del proyecto Mototaxi. Nunca exponer service_role.
