-- Apply after admin_broker_capacity.sql. Existing account and listing rows are untouched.
begin;
do $guard$
declare sig text;
begin
  foreach sig in array array['validate_listing_security()', 'apply_professional_plan_loss(uuid)', 'owner_reactivate_listing(uuid)'] loop
    if position('owner_free_limit(' in pg_get_functiondef(('public.' || sig)::regprocedure)) = 0 then
      raise exception 'Missing account-specific quota in %', sig;
    end if;
  end loop;
end $guard$;

alter table public.admin_broker_capacity alter column free_limit set default 5;

create or replace function public.owner_free_limit(uid uuid, kind text)
returns integer language sql stable set search_path = public as $f$
  select case
    when kind = 'imobiliaria' then
      case when exists (
        select 1 from auth.users u
        where u.id = uid and u.created_at < timestamptz '2026-12-17T23:33:56.000Z'
      ) then 10 else 5 end
    when kind = 'corretor' then coalesce(
      (select c.free_limit from public.admin_broker_capacity c where c.owner_id = uid), 5
    )
    else public.get_account_free_active_limit(kind)
  end
$f$;
revoke all on function public.owner_free_limit(uuid,text) from public, anon, authenticated;
commit;
