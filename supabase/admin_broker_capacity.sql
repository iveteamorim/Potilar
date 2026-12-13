-- Managed quotas are independent of subscriptions. Preserve explicit overrides.
begin;
create table if not exists public.admin_broker_capacity (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  free_limit integer not null default 20 check (free_limit >= 0)
);
alter table public.admin_broker_capacity enable row level security;
revoke all on public.admin_broker_capacity from public, anon, authenticated;
grant select,insert on public.admin_broker_capacity to service_role;

create or replace function public.owner_free_limit(uid uuid, kind text)
returns integer language sql stable set search_path = public as $f$
  select coalesce((select free_limit from public.admin_broker_capacity
    where owner_id=uid and kind='corretor'),public.get_account_free_active_limit(kind))
$f$;
revoke all on function public.owner_free_limit(uuid,text) from public,anon,authenticated;

-- Only the reviewed production versions can be patched. Do not overwrite later rules.
do $patch$
declare r record; src text; old_call text; new_call text;
begin
  for r in select * from (values
    ('validate_listing_security()','new.owner_id','owner_profile','5cf72eda5ed39d7f87d36b26fb7dd828'),
    ('apply_professional_plan_loss(uuid)','target_user_id','profile_row','cdd0d0d9a90898fc4a8ca28630e1a2bb'),
    ('owner_reactivate_listing(uuid)','auth.uid()','owner_profile','98f8cbd295a4f9843891b6b0c7aa909d')
  ) v(sig,uid,rec,digest) loop
    src:=pg_get_functiondef(('public.'||r.sig)::regprocedure);
    old_call:='public.get_account_free_active_limit('||r.rec||'.account_type)';
    new_call:='public.owner_free_limit('||r.uid||','||r.rec||'.account_type)';
    if strpos(src,new_call)>0 then continue; end if;
    if md5(src)<>r.digest or strpos(src,old_call)=0 then raise exception 'Unexpected definition: %',r.sig; end if;
    execute replace(src,old_call,new_call);
  end loop;
end $patch$;
commit;
