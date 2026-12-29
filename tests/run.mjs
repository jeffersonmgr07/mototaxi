import {PGlite} from '@electric-sql/pglite'
import {readFileSync,readdirSync} from 'node:fs'
const db=new PGlite()
try {
 await db.exec(`create role authenticated; create role anon; create schema auth;
 create table auth.users(id uuid primary key, raw_user_meta_data jsonb,phone text,phone_confirmed_at timestamptz,email text,email_confirmed_at timestamptz);
 create schema storage; create table storage.objects(bucket_id text,name text); create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create function auth.jwt() returns jsonb language sql as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
 grant usage on schema auth to authenticated;`)
 for(const f of readdirSync('supabase/migrations').sort()) if(f.endsWith('.sql')) await db.exec(readFileSync('supabase/migrations/'+f,'utf8'))
 // PGlite has no PostGIS. Only stub polygon resolution here. Run tests/territory.sql with PostGIS.
 await db.exec(`create table moto.areas(code text,kind text,active boolean,attributes jsonb);
 create table moto.edits(actor uuid,payload jsonb);
 create function moto.at_area(label text) returns moto.areas language sql as $$ select * from moto.areas where active and code=label limit 1 $$;`)
 const fleet=readFileSync('supabase/postgis/20261229090000_fleet.sql','utf8')
 await db.exec(fleet.slice(0,fleet.indexOf('create function moto.at_area'))+fleet.slice(fleet.indexOf('create function moto.fleet_guard')))
 console.log((await db.exec(readFileSync("tests/files.mock.sql","utf8"))).flatMap(r=>r.rows))
 console.log((await db.exec(readFileSync("tests/identity.sql","utf8"))).flatMap(r=>r.rows))
 await db.exec(readFileSync("supabase/postgis/20261229120000_market.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261229124500_calibration.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261229140000_phase09.sql","utf8"))
 console.log((await db.exec(readFileSync("tests/phase09.sql","utf8"))).flatMap(r=>r.rows))
 console.log((await db.exec(readFileSync("tests/market.sql","utf8"))).flatMap(r=>r.rows))
 console.log((await db.exec(readFileSync('tests/pilot.sql','utf8'))).flatMap(r=>r.rows))
} catch(e){console.error(e.message,e.where,e.position);process.exitCode=1} finally {await db.close()}
