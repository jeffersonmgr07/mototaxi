# Arquitectura
HTML y módulos JS sin librerías de ejecución. La demo usa almacenamiento local. El piloto consume Auth y PostgREST por HTTPS con persistencia del SDK web y Keystore en Android. El trabajador de servicio solo almacena recursos estáticos. Las acciones exigen conexión y actualización manual.
La función pública invoca una operación privada que resuelve auth.uid(), bloquea filas y registra los cambios en una transacción. El cliente no fija el precio ni aprueba identidades.
