# Datos y operación de prueba
Aplicar supabase/migrations en orden únicamente a un proyecto Supabase vacío. El script histórico 01_profiles.sql es redundante. public.profiles se genera al registrar una cuenta. El esquema moto contiene testers, drivers, rides, entries y audit. No exponerlo en la API.
Para una prueba controlada el operador debe comprobar dos cuentas de ensayo con celulares confirmados y sustituir los marcadores por sus UUID. Usar únicamente en SQL Editor de Mototaxi.
```sql
insert into moto.testers(id)
select id from auth.users where phone_confirmed_at is not null
and id in ('<pasajero>'::uuid,'<conductor>'::uuid) on conflict do nothing;
```
Tras enviar la placa ficticia y revisar la solicitud, asignar una referencia UUID estable por identidad de ensayo. No generar otra para la misma persona.
```sql
select moto.verify_driver('<conductor>', '<referencia_estable>', current_date+1);
```
Solo habilita pruebas. La revisión documental real sigue pendiente. Las llamadas del cliente son POST /rest/v1/rpc/mototaxi con action, trip, a y b. Ver web/piloto.js. La referencia del viaje se comparte entre ambos probadores. No compartir el PIN antes del abordaje simulado.
