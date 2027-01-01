create schema af_uid_check_private;
revoke all on schema af_uid_check_private from public, anon, authenticated;
grant usage on schema af_uid_check_private to service_role;
create table af_uid_check_private.attempts (
 caller uuid not null,
 requested_at timestamptz not null default clock_timestamp()
);
create index af_uid_check_attempts_time on af_uid_check_private.attempts(requested_at);
create index af_uid_check_attempts_caller_time on af_uid_check_private.attempts(caller,requested_at);
alter table af_uid_check_private.attempts enable row level security;
revoke all on af_uid_check_private.attempts from public, anon, authenticated;
grant select, insert, delete on af_uid_check_private.attempts to service_role;
create table af_uid_check_private.catalog (
 id boolean primary key default true check(id),
 yalla_code text,
 requested_at timestamptz,
 updated_at timestamptz
);
alter table af_uid_check_private.catalog enable row level security;
revoke all on af_uid_check_private.catalog from public, anon, authenticated;
grant select,insert,update on af_uid_check_private.catalog to service_role;
insert into af_uid_check_private.catalog(id) values(true);
create function public.af_uid_check_gate(p_caller uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare t timestamptz:=clock_timestamp();
begin
 if p_caller is null then return false; end if;
 perform pg_catalog.pg_advisory_xact_lock(111657126, 7001);
 delete from af_uid_check_private.attempts where requested_at<t-interval '24 hours';
 if (select count(*) from af_uid_check_private.attempts where caller=p_caller and requested_at>=t-interval '1 minute')>=3
 or (select count(*) from af_uid_check_private.attempts where caller=p_caller)>=12
 or (select count(*) from af_uid_check_private.attempts where requested_at>=t-interval '1 minute')>=10
 or (select count(*) from af_uid_check_private.attempts where requested_at>=t-interval '1 hour')>=60
 or (select count(*) from af_uid_check_private.attempts)>=200 then return false; end if;
 insert into af_uid_check_private.attempts(caller,requested_at) values(p_caller,t);
 return true;
end; $$;
revoke all on function public.af_uid_check_gate(uuid) from public, anon, authenticated;
grant execute on function public.af_uid_check_gate(uuid) to service_role;
create function public.af_uid_check_yalla_catalog(p_code text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r af_uid_check_private.catalog; t timestamptz:=clock_timestamp();
begin
 select * into r from af_uid_check_private.catalog where id for update;
 if p_code is not null then
   if p_code !~ '^[a-zA-Z0-9_ -]{1,64}$' then raise exception 'Invalid supplier game code'; end if;
   update af_uid_check_private.catalog set yalla_code=p_code,updated_at=t where id;
   return jsonb_build_object('code',p_code,'refresh',false);
 end if;
 if r.yalla_code is not null and r.updated_at>t-interval '7 days' then return jsonb_build_object('code',r.yalla_code,'refresh',false); end if;
 if r.requested_at>t-interval '10 minutes' then return jsonb_build_object('code',null,'refresh',false); end if;
 update af_uid_check_private.catalog set requested_at=t where id;
 return jsonb_build_object('code',null,'refresh',true);
end; $$;
revoke all on function public.af_uid_check_yalla_catalog(text) from public, anon, authenticated;
grant execute on function public.af_uid_check_yalla_catalog(text) to service_role;