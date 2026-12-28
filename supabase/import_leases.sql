begin;
create table public.import_leases(owner_id uuid primary key, token uuid not null, expires_at timestamptz not null);
alter table public.import_leases enable row level security;
revoke all on public.import_leases from public,anon,authenticated;
grant select,insert,update,delete on public.import_leases to service_role;
create function public.import_lease(p_owner uuid,p_token uuid,p_release boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if p_release then
    delete from public.import_leases where owner_id=p_owner and token=p_token;
  else
    insert into public.import_leases values(p_owner,p_token,clock_timestamp()+interval '20 minutes')
    on conflict(owner_id) do update set token=excluded.token,expires_at=excluded.expires_at
    where public.import_leases.expires_at<=clock_timestamp();
  end if;
  return found;
end;
$$;
revoke all on function public.import_lease(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.import_lease(uuid,uuid,boolean) to service_role;
commit;
