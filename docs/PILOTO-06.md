# MotoDriver 0.6 · Piloto cerrado

La web y Android usan el mismo código. Aplicar primero supabase/migrations en orden y después supabase/postgis/20261229082000_territory.sql en un proyecto con esquema extensions y PostGIS disponible. El segundo paso se separa porque PGlite no incluye PostGIS. No repetir en el proyecto del piloto si ya está aplicado.

## Pruebas con dos cuentas invitadas

- En Mi perfil, guardar una foto de prueba, ciudad y teléfono. Configurar los números ficticios de Yape y Plin solo en la cuenta conductora. Autorizar compartir el teléfono si se desea. Para mostrarlo hace falta verificación del operador. El avatar JPEG se guarda en el perfil privado, separado del expediente.
- Solicitar un viaje de prueba y pasar su código al conductor aprobado. Antes del inicio comprobar el contacto en ambas cuentas. El marcador pide confirmar y WhatsApp abre un chat. El tercero no debe obtener datos. Los números de pago son declarados por el conductor, sin validación bancaria. No transferir. La aplicación no puede retirar números ya vistos o conservados por otra aplicación.
- Iniciar con PIN. Comprobar que el contacto de llamada desaparece, mientras el pasajero sigue viendo los datos de pago. Terminar y calificar en ambos sentidos. Verificar también cancelación y pérdida de conexión. La consulta de estado en primer plano se repite cada 12 segundos. La comisión simulada sigue siendo el 10 % con retención y liquidación preexistentes.
- Mover un marcador consulta Photon sin identificador de cuenta con coordenadas a cuatro decimales. Es una referencia cercana que puede ser inexacta. Para evitar esa consulta al confirmar el punto, escribir un nombre manual. Para los recientes anteriores usar Mis direcciones → Identificar recientes. No se envían recorridos completos al geocodificador. Antes de escalar contratar o alojar buscador y teselas compatibles con el tráfico previsto.
- Buenos conductores es opcional. Las lecciones de ejemplo están en borrador. El operador debe aprobar contenidos antes de marcar published en moto.lessons. Cada temporada se configura en moto.seasons por año calendario de Lima, con beneficios descriptivos y live apagado. El avance registra lectura declarada, no certifica capacitación. No existe entrega de premios. Crear la temporada siguiente antes del cambio de año.

## Zonas y tarifas

En la web con rol administrador y segundo factor, abrir Revisión del piloto → Zonas y tarifas. Dibujar o pegar un Polygon simple GeoJSON en orden longitud, latitud. Guardar con nombre único, tipo, prioridad y atributos JSON de fuente, verificación y acceso. Seleccionar el área para editar sus vértices. Una zona cerrada y activa debe tener prioridad superior a las de cobertura. Desactivar una zona la excluye de la búsqueda. Exportación de todas las zonas en FeatureCollection. Los cambios se auditan en moto.edits.

Cargar los límites comprobados de Pachacámac y Manchay antes de activar. Crear cada ruta de ida y retorno por separado. Si se indica monto fijo prevalece sobre kilómetros. Se suma el recargo del destino y se redondea hacia arriba. El estimador usa rutas verificadas, nunca factura la recta. No hay zonas precargadas ni permisos inferidos. En el plan del pasajero autenticado se distingue la estimación del viaje de ensayo de S/ 3.00. El libro de movimientos sigue ligado únicamente a la tarifa fija del piloto.

Pendientes del plan maestro: validación territorial en campo, restauración de versiones, tarifas vinculantes al reservar, restricciones de vehículos, ofertas atómicas, grupos, rastreo GPS compartido, aprendizaje histórico y panel analítico. No habilitar viajes comerciales con esta versión.

## Verificación

Ejecutar npm test. En el servidor de pruebas comprobar select moto.estimate(2,null,0), moto.estimate(3,null,0), moto.estimate(5,null,0), moto.estimate(5.01,null,0), moto.estimate(16,null,0). Se esperan 300, 400, 700, 750 y NULL con los parámetros iniciales. Validar en dos dispositivos antes de ampliar el piloto. La firma Android es temporal.
