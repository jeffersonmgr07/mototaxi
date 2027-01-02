import {PGlite} from '@electric-sql/pglite'
import {readFileSync,readdirSync} from 'node:fs'
const db=new PGlite()
try {
 await db.exec(`create role service_role; create role authenticated; create role anon; create schema auth;create table auth.sessions(id uuid,user_id uuid,created_at timestamptz);
 create table auth.users(id uuid primary key, raw_user_meta_data jsonb,phone text,phone_confirmed_at timestamptz,email text,email_confirmed_at timestamptz);
 create schema storage; create table storage.objects(bucket_id text,name text); create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create function auth.jwt() returns jsonb language sql as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
 grant usage on schema auth to authenticated;`)
 for(const f of readdirSync('supabase/migrations').sort()) if(f.endsWith('.sql')) await db.exec(readFileSync('supabase/migrations/'+f,'utf8'))
 // PGlite has no PostGIS. Only stub polygon resolution here. Run tests/territory.sql with PostGIS.
 await db.exec(`create table moto.areas(code text,kind text,active boolean,attributes jsonb);
 create table moto.edits(actor uuid,payload jsonb,ts timestamptz default now());
 create function moto.at_area(label text) returns moto.areas language sql as $$ select * from moto.areas where active and code=label limit 1 $$;`)
 const fleet=readFileSync('supabase/postgis/20261229090000_fleet.sql','utf8')
 await db.exec(fleet.slice(0,fleet.indexOf('create function moto.at_area'))+fleet.slice(fleet.indexOf('create function moto.fleet_guard')))
 console.log((await db.exec(readFileSync("tests/files.mock.sql","utf8"))).flatMap(r=>r.rows))
 console.log((await db.exec(readFileSync("tests/identity.sql","utf8"))).flatMap(r=>r.rows))
 await db.exec(readFileSync("supabase/postgis/20261229120000_market.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261229124500_calibration.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261229140000_phase09.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261229193000_negotiation.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261229213000_driver_workspace.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261229230000_dispatch.sql","utf8"))
 const script=readFileSync("tests/phase09.sql","utf8")
 const runs=Number(process.env.MOTO_CYCLES||1),times=[]
 if(!Number.isInteger(runs)||runs<1||runs>1000)throw Error("MOTO_CYCLES 1–1000")
 for(let i=0;i<runs;i++){
  const start=performance.now()
  const result=await db.exec(script)
  if(!i)console.log(result.flatMap(r=>r.rows))
  times.push(performance.now()-start)
 }
 times.sort((a,b)=>a-b)
 console.log(runs,'sequential PGlite cycles, p95 ms',Math.ceil(times[Math.ceil(runs*.95)-1]))
 console.log((await db.exec(readFileSync("tests/market.sql","utf8"))).flatMap(r=>r.rows))
 console.log((await db.exec(readFileSync('tests/pilot.sql','utf8'))).flatMap(r=>r.rows))
 await db.exec(readFileSync('supabase/postgis/20261230030000_journey.sql','utf8'))
 await db.exec(readFileSync("supabase/postgis/20261230130000_experience.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261230143000_checkout_tracking.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261230190000_mp_orders.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261230191000_minimum.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261230192000_groups.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261230193000_support.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261231070000_continuity.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261231090000_topup.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261231090500_pilot_checkout.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261231091000_block2.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261231091500_profile.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261231092000_verify.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261231092500_help.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261231093000_phone_review.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261231185000_map_icons.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20261231185500_checkout_pro.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20270101015000_neutral_markers.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20270101031000_operations.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20270101160000_fleet_map.sql","utf8"))
 await db.exec("set role anon;select public.moto_follow(gen_random_uuid());reset role;")
 await db.exec(readFileSync("tests/block2.sql" ,"utf8"))
 console.log((await db.exec(readFileSync('tests/journey.sql','utf8'))).flatMap(r=>r.rows))
 await db.exec("select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false)")
 const approval=readFileSync('tests/files.mock.sql','utf8').replace("assert public.mototaxi('view')->>'available'='1000';",`
 assert public.moto_market('claim')->>'credited'='1000';
 assert public.mototaxi('view')->>'available'='1000';
 perform set_config('request.jwt.claim.sub',a,true);
 perform public.moto_fleet('unit','{"plate":"ABC123","model":"Torito","seats":3,"enabled":true,"approved_areas":[],"blocked_areas":[]}');
 assert public.moto_fleet_map()#>>'{units,0,plate}'='ABC123';
 assert not (public.moto_fleet_map()#>'{units,0}' ? 'lat');
 assert public.moto_operations('{}')->>'radius'='3';
 perform public.moto_operations('{"action":"map","radius":4,"refresh":15,"was_radius":3,"was_refresh":20}');
 assert public.moto_operations('{}')->>'refresh'='15';
 perform public.moto_market('cases');perform public.moto_market('groups');perform public.moto_market('cancel_stats');
 perform public.moto_market('addresses','{"revision":0,"items":[{"name":"Casa","lat":-12.2,"lng":-76.85}]}');
 perform public.moto_market('emergency','{"contact":{"country":"PE","name":"Prueba","phone":"+51911111111","relation":"Amiga"}}');
 assert public.moto_market('my_data')#>>'{emergency,relation}'='Amiga';
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert public.moto_market('my_data')->'emergency'='null'::jsonb;
 begin assert public.moto_operations('{}')->>'radius'='3';
 perform public.moto_operations('{"action":"map","radius":4,"refresh":15,"was_radius":3,"was_refresh":20}');
 assert public.moto_operations('{}')->>'refresh'='15';
 perform public.moto_market('cases');raise exception 'ACL';exception when insufficient_privilege then null;end;
 ${readFileSync('tests/care.sql','utf8')}
 `)
 console.log('Final approval and fleet', (await db.exec(approval)).flatMap(r=>r.rows))
 console.log((await db.exec(readFileSync("tests/group-live.sql","utf8"))).flatMap(r=>r.rows))
 await db.exec("create function moto.territory(op text,data jsonb) returns jsonb language plpgsql as $$begin if not moto.confirmed() then raise insufficient_privilege; end if;return data;end$$;")
 await db.exec(readFileSync("supabase/postgis/20270101173000_console_session.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20270101190000_people.sql","utf8"))
 await db.exec(readFileSync("tests/console.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20270101202900_finance.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20270101203000_business.sql","utf8"))
 await db.exec(readFileSync("supabase/postgis/20270102090000_audit_reports.sql","utf8"))
 await db.exec(readFileSync("tests/audit.sql","utf8"))
 await db.exec(readFileSync("tests/business.sql","utf8"))
 await db.exec(readFileSync("tests/group-live.sql","utf8"))
} catch(e){console.error(e.message,e.where,e.position);process.exitCode=1} finally {await db.close()}
