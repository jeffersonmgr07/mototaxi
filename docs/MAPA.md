# MotoDriver · Piloto web
Cloudflare Pages compila main con npm run build y publica web. npm ci --ignore-scripts y npm test preparan los archivos locales. Leaflet y Auth se sirven en el mismo origen. Aplicar la migración my_trips para el historial. No se modifican roles, invitaciones ni verificaciones.

El mapa comienza en la plaza de Pachacámac. GPS solo a pedido. El mapa descarga las teselas visibles de OpenStreetMap y las búsquedas explícitas usan Photon en Lima. No usar domicilios particulares ni documentos reales en el piloto. No almacenar mapas sin conexión. Los servicios públicos deben sustituirse por proveedores con capacidad acordada antes de escalar. La distancia es geodésica, no una ruta vial.

Favoritos y últimos destinos se guardan por cuenta en el navegador. Un trayecto seleccionado se puede recuperar en la misma pestaña tras el acceso con Google durante 15 minutos. Se muestra el historial de las últimas 30 solicitudes del usuario. El conductor adjunta documentos de prueba en tres etapas. El reverso usa una segunda ruta privada de identity con UUID propio. Clientes previos siguen compatibles.

Comprobar en móvil y escritorio el menú, GPS denegado, búsqueda sin resultados, movimiento de los dos puntos, guardado y borrado, retorno de Google, usuario sin invitación y confirmación para piloto. Probar el registro con JPG ficticios de menos de 4 MB, sin usar documentos reales.
