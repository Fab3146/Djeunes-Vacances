-- Additive extension. Legacy tables, functions and all existing votes survive.
create table if not exists a9_planning (
 trip_id uuid references a9_trips(id) on delete cascade,
 field_key text not null check(field_key in ('planning','chosen') or field_key ~ '^(finalist|checks):f[1-3]$' or field_key ~ '^ballot:p[1-9]$'),
 value jsonb not null,
 version bigint not null default 1,
 primary key(trip_id,field_key)
);
create or replace function a9_snapshot_v2(p_hash text) returns jsonb
language sql volatile security invoker set search_path=public as $$
 select jsonb_build_object('revision',t.revision,'fields',coalesce(a9_snapshot(p_hash)->'fields','{}'::jsonb)||coalesce(f.fields,'{}'::jsonb),'versions',coalesce(a9_snapshot(p_hash)->'versions','{}'::jsonb)||coalesce(f.versions,'{}'::jsonb))
 from a9_trips t cross join lateral (select jsonb_object_agg(field_key,value) fields,jsonb_object_agg(field_key,version) versions from a9_planning where trip_id=t.id) f where t.access_hash=p_hash
$$;
create or replace function a9_apply_v2(p_hash text,p_ops jsonb,p_revision bigint default null) returns jsonb
language plpgsql security invoker set search_path=public as $$
declare t a9_trips;op jsonb;k text;actual bigint;base_ops jsonb:='[]'::jsonb;
begin
 select * into t from a9_trips where access_hash=p_hash for update;
 if not found then return null;end if;
 if p_revision is not null and t.revision<>p_revision then raise exception 'conflict' using errcode='40001';end if;
 if jsonb_typeof(p_ops)<>'array' or jsonb_array_length(p_ops)>1000 then raise exception 'invalid operations';end if;
 for op in select value from jsonb_array_elements(p_ops) loop
  k:=op->>'key';
  if k in ('planning','chosen') or k ~ '^(finalist|checks):f[1-3]$' or k ~ '^ballot:p[1-9]$' then
   actual:=null;select version into actual from a9_planning where trip_id=t.id and field_key=k;
   if coalesce(actual,0)<>(op->>'version')::bigint then raise exception 'conflict' using errcode='40001';end if;
  else base_ops:=base_ops||jsonb_build_array(op);end if;
 end loop;
 -- Legacy validation and writes run in this same transaction and hold the trip lock.
 perform a9_apply(p_hash,base_ops,null);
 for op in select value from jsonb_array_elements(p_ops) loop
  k:=op->>'key';
  if k in ('planning','chosen') or k ~ '^(finalist|checks):f[1-3]$' or k ~ '^ballot:p[1-9]$' then
   insert into a9_planning values(t.id,k,op->'value',1) on conflict(trip_id,field_key) do update set value=excluded.value,version=a9_planning.version+1;
  end if;
 end loop;
 return a9_snapshot_v2(p_hash);
end $$;
revoke all on function a9_snapshot_v2(text) from public;
revoke all on function a9_apply_v2(text,jsonb,bigint) from public;
grant select,insert,update,delete on a9_planning to authenticator;
grant execute on function a9_snapshot_v2(text),a9_apply_v2(text,jsonb,bigint) to authenticator;
