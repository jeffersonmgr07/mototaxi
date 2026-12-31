-- Preserve independent payment settings, including concurrent edits.
do $$
declare src text:=pg_get_functiondef('moto.service(text,jsonb)'::regprocedure);
begin
 if position('yape=excluded.yape,plin=excluded.plin' in src)=0 then raise exception 'Review preferences API'; end if;
 execute replace(src,'yape=excluded.yape,plin=excluded.plin',
  'yape=case when data->>''personal_only''=''true'' then preferences.yape else excluded.yape end,plin=case when data->>''personal_only''=''true'' then preferences.plin else excluded.plin end');
end$$;
