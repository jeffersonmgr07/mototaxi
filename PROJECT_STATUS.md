# Piloto 0.8 · Actualización

Consultar [alcance, pruebas y pendientes de la fase de despacho](docs/PILOTO-08.md). Los informes anteriores se conservan como historial.

# Piloto cerrado · 29 de diciembre de 2026

Consulta [las pruebas de perfiles y recorridos](docs/PILOTO-06.md) y [las reglas actuales de flota y cobertura](docs/PILOTO-07.md). El informe anterior se conserva como historial. Los viajes, comisiones y cobros siguen en simulación. Falta validar la cobertura, probar dos cuentas en teléfonos físicos y completar la asignación grupal, negociación y seguimiento.

# Informe de entrega · 28 de diciembre de 2026
La versión 0.3 exigía SMS aun con el proveedor deshabilitado. La 0.4 permite crear una identidad por correo y registrar el celular después. Se mantuvieron main, Supabase Ohio y el piloto cerrado. Se corrigió el bloqueo anterior de altas por correo y una prueba que interpretaba una variable JWT vacía como JSON.

| Área | Estado | Evidencia o límite |
|---|---|---|
| Migración de identidad, RLS y controles de revisión | COMPLETADA Y VERIFICADA | Prueba SQL con reversión. Sin usuarios, viajes ni revisiones residuales |
| Compilación, firmas, descargas y publicación web privada | COMPLETADA Y VERIFICADA | Android pilot 52387852036 y comprobación de SHA-256 de las dos descargas |
| Alta y recuperación por correo, persistencia y cierre | IMPLEMENTADA PENDIENTE DE PRUEBAS | Falta correo real, retorno, renovación y reconexión |
| Perfil, documentos y administración | IMPLEMENTADA PENDIENTE DE PRUEBAS | SQL verificado. Catálogo simulado en PGlite. Faltan carga real y cuenta administradora autorizada |
| Biometría local y retorno Android | IMPLEMENTADA PENDIENTE DE PRUEBAS | Compilación sin prueba física |
| Google y correo externo | PENDIENTE DE CONFIGURACIÓN EXTERNA | Cliente OAuth, redirecciones y comprobar SMTP |
| Passkeys web | PENDIENTE DE CONFIGURACIÓN EXTERNA | Código experimental desactivado, requiere dominio definitivo y pruebas |
| Actualización sin reinstalar | BLOQUEADA | Falta custodia de clave de firma estable |
| Gestión individual de dispositivos, CAPTCHA, Credential Manager e iOS | NO INICIADA | No confundir el cierre global con un inventario de dispositivos |

Cambios principales en 89d47e2 (migración y pruebas), 7affcdf (cliente y PWA) y 7914794 (APK y CI). Consultar el historial para la documentación y las pruebas adicionales. El piloto no consume SMS ni WhatsApp. No se contrataron servicios. El costo de SMTP, dominio y ampliación de cuotas depende del proveedor y volumen.
