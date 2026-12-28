import {PGlite} from '@electric-sql/pglite'
import {readFileSync,readdirSync} from 'node:fs'
const db=new PGlite()
try {
 await db.exec(`create role authenticated; create role anon; create schema auth;
 create table auth.users(id uuid primary key, raw_user_meta_data jsonb,phone text,phone_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
 grant usage on schema auth to authenticated;`)
 for(const f of readdirSync('supabase/migrations').sort()) if(f.endsWith('.sql')) await db.exec(readFileSync('supabase/migrations/'+f,'utf8'))
 console.log((await db.exec(readFileSync('tests/pilot.sql','utf8'))).flatMap(r=>r.rows))
} catch(e){console.error(e.message,e.where,e.position);process.exitCode=1} finally {await db.close()}
