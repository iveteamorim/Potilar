begin;

-- Keep the live trigger and add a narrow exception for managed broker accounts.
do $migration$
declare
  definition text := pg_get_functiondef('public.validate_profile_security()'::regprocedure);
  broker_marker constant text := $check$if new.account_type = 'corretor' then$check$;
  cpf_marker constant text := 'if not public.is_valid_cpf(new.advertiser_document)';
  creci_marker constant text := 'if length(trim(coalesce(new.creci, ''''))) < 3';
  broker_pos integer;
  cpf_pos integer;
  creci_pos integer;
  managed constant text := $predicate$(
    coalesce(auth.role(), '') = 'service_role'
    and exists (
      select 1 from auth.users u where u.id = new.id
        and u.email ~ '^corretor\.[a-f0-9]{12}@acesso\.potilar\.com\.br$'
        and u.raw_user_meta_data -> 'admin_corretor' = 'true'::jsonb
    )
  )$predicate$;
begin
  if strpos(definition, 'managed_broker_documents') = 0 then
    broker_pos := strpos(definition, broker_marker);
    cpf_pos := strpos(definition, cpf_marker);
    creci_pos := strpos(definition, creci_marker);
    if broker_pos = 0 or cpf_pos <= broker_pos or creci_pos <= cpf_pos
      or strpos(substring(definition from broker_pos for creci_pos - broker_pos), 'elsif') > 0
    then
      raise exception 'Unexpected validate_profile_security definition';
    end if;
    definition := overlay(definition placing
      creci_marker || ' and not (nullif(trim(coalesce(new.creci, '''')), '''') is null and ' || managed || ')'
      from creci_pos for length(creci_marker));
    definition := overlay(definition placing
      cpf_marker || ' and not (nullif(trim(coalesce(new.advertiser_document, '''')), '''') is null and ' || managed || ') /* managed_broker_documents */'
      from cpf_pos for length(cpf_marker));
    execute definition;
  end if;
end
$migration$;

create or replace function public.reserve_managed_broker_launch_seat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_seat integer;
begin
  if coalesce(auth.role(), '') <> 'service_role'
    or new.account_type is distinct from 'corretor'
    or new.role is distinct from 'owner'
    or not exists (
      select 1 from auth.users u where u.id = new.id
        and u.email ~ '^corretor\.[a-f0-9]{12}@acesso\.potilar\.com\.br$'
        and u.raw_user_meta_data -> 'admin_corretor' = 'true'::jsonb
    )
  then return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(7020, 20);
  if exists (select 1 from public.launch_broker_imports where broker_id = new.id) then
    return new;
  end if;
  select coalesce(max(seat), 0) + 1 into next_seat from public.launch_broker_imports;
  if next_seat <= 20 then
    insert into public.launch_broker_imports (broker_id, seat) values (new.id, next_seat);
  end if;
  return new;
end;
$$;

revoke all on function public.reserve_managed_broker_launch_seat() from public, anon, authenticated;
drop trigger if exists reserve_managed_broker_launch_seat on public.profiles;
create trigger reserve_managed_broker_launch_seat
after insert or update of account_type on public.profiles
for each row execute function public.reserve_managed_broker_launch_seat();

set local request.jwt.claim.role = 'service_role';

-- Promote existing managed accounts in signup order without touching personal accounts.
do $migration$
declare
  broker record;
begin
  for broker in
    select p.id from public.profiles p join auth.users u on u.id = p.id
    where p.role = 'owner' and p.account_type in ('particular', 'corretor')
      and u.email ~ '^corretor\.[a-f0-9]{12}@acesso\.potilar\.com\.br$'
      and u.raw_user_meta_data -> 'admin_corretor' = 'true'::jsonb
      and not exists (select 1 from public.launch_broker_imports b where b.broker_id = p.id)
    order by u.created_at, p.id
  loop
    update public.profiles set account_type = 'corretor' where id = broker.id;
  end loop;
end
$migration$;

commit;
