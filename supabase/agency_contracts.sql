begin;
set local lock_timeout = '3s';
create table public.agency_contracts (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 slots integer not null check(slots between 81 and 100000),
 monthly_cents integer not null check(monthly_cents>0),
 highlights integer not null check(highlights between 0 and slots),
 days integer not null check(days in (7,15,30)),
 valid_until date not null,
 enabled boolean not null default false,
 changed_by uuid not null,
 version uuid not null default gen_random_uuid(),
 used_month date,
 used integer not null default 0 check(used>=0)
);
alter table public.agency_contracts enable row level security;
revoke all on public.agency_contracts from public,anon,authenticated;
grant select,insert,update on public.agency_contracts to service_role;

create function public.agency_limit(uid uuid,kind text) returns integer
language sql stable set search_path=public as $f$
 select slots from public.agency_contracts
 where kind='imobiliaria' and owner_id=uid and enabled
 and valid_until >= (now() at time zone 'America/Fortaleza')::date
$f$;
revoke all on function public.agency_limit(uuid,text) from public,anon,authenticated;

do $patch$
declare r record; src text; old_call text:='public.get_account_paid_active_limit(owner_profile.professional_plan)';
begin
 for r in select * from (values
 ('validate_listing_security()','new.owner_id','3992b77ee3110437baef31acfd618621'),
 ('owner_reactivate_listing(uuid)','auth.uid()','50447f76ee2d5375ac2f6b08c3cbb287')
 ) v(sig,uid,digest) loop
  src:=pg_get_functiondef(('public.'||r.sig)::regprocedure);
  if md5(src)<>r.digest or strpos(src,old_call)=0 then raise exception 'Unexpected function %',r.sig; end if;
  execute replace(src,old_call,'coalesce('||old_call||',public.agency_limit('||r.uid||',owner_profile.account_type))');
 end loop;
end $patch$;

create function public.use_agency_highlight(uid uuid, target uuid) returns boolean
language plpgsql set search_path=public as $f$
declare c public.agency_contracts; m date:=date_trunc('month',now() at time zone 'America/Fortaleza')::date;
begin
 select * into c from public.agency_contracts where owner_id=uid and enabled
 and valid_until >= (now() at time zone 'America/Fortaleza')::date for update;
 if not found or not exists(select 1 from public.profiles where id=uid and account_type='imobiliaria' and professional_plan is null) then return false; end if;
 if c.used_month is distinct from m then c.used:=0; end if;
 if c.used>=c.highlights then return false; end if;
 update public.listings set featured_plan=c.days::text||'_days', featured_payment_status='confirmed',
 featured_payment_amount=0, featured_starts_at=now(), featured_expires_at=now()+make_interval(days=>c.days), updated_at=now()
 where id=target and owner_id=uid and status='approved' and payment_status is distinct from 'pix_pending'
 and (listing_expires_at is null or listing_expires_at>now())
 and coalesce(featured_payment_status,'not_requested') in ('not_requested','confirmed')
 and (featured_expires_at<=now() or (featured_expires_at is null and featured_payment_status is distinct from 'confirmed'));
 if not found then return false; end if;
 update public.agency_contracts set used_month=m,used=c.used+1 where owner_id=uid;
 return true;
end $f$;
revoke all on function public.use_agency_highlight(uuid,uuid) from public,anon,authenticated;
grant execute on function public.use_agency_highlight(uuid,uuid) to service_role;
commit;
