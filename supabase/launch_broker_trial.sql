begin;

alter table public.launch_broker_imports
  add column if not exists trial_started_at timestamptz,
  add column if not exists trial_expires_at timestamptz;

alter table public.listings
  add column if not exists launch_trial_expires_at timestamptz;

grant select on public.launch_broker_imports to service_role;

create or replace function public.set_launch_trial_listing_expiry()
returns trigger language plpgsql security definer
set search_path = ''
as $$
declare
  deadline timestamptz;
  started timestamptz := statement_timestamp();
begin
  if new.status is distinct from 'approved'
    or (tg_op = 'UPDATE' and old.status = 'approved')
    or new.publication_kind = 'avulso'
    or exists (select 1 from public.profiles where id = new.owner_id and professional_plan is not null)
  then return new; end if;

  select trial_expires_at into deadline from public.launch_broker_imports
    where broker_id = new.owner_id for update;
  if not found then return new; end if;

  if deadline is null then
    deadline := started + interval '90 days';
    update public.launch_broker_imports
      set trial_started_at = started, trial_expires_at = deadline where broker_id = new.owner_id;
  elsif deadline <= started then
    raise exception 'LAUNCH_TRIAL_EXPIRED';
  end if;

  new.listing_expires_at := deadline;
  new.launch_trial_expires_at := deadline;
  return new;
end;
$$;

revoke all on function public.set_launch_trial_listing_expiry() from public, anon, authenticated;
drop trigger if exists set_launch_trial_listing_expiry on public.listings;
create trigger set_launch_trial_listing_expiry
  before insert or update of status on public.listings
  for each row execute function public.set_launch_trial_listing_expiry();

create or replace function public.extend_launch_broker_trial(p_broker uuid, p_expected_expiry timestamptz)
returns timestamptz language plpgsql security definer
set search_path = ''
as $$
declare
  old_deadline timestamptz;
  new_deadline timestamptz;
begin
  select trial_expires_at into old_deadline from public.launch_broker_imports
    where broker_id = p_broker for update;
  if old_deadline is null or old_deadline is distinct from p_expected_expiry then
    raise exception 'LAUNCH_TRIAL_CHANGED';
  end if;
  if exists (select 1 from public.profiles where id = p_broker and professional_plan is not null) then
    raise exception 'LAUNCH_TRIAL_PAID_PLAN';
  end if;

  new_deadline := greatest(old_deadline, statement_timestamp()) + interval '30 days';
  update public.launch_broker_imports set trial_expires_at = new_deadline where broker_id = p_broker;
  update public.listings set listing_expires_at = new_deadline,
    launch_trial_expires_at = new_deadline, updated_at = statement_timestamp()
    where owner_id = p_broker and status = 'approved'
      and launch_trial_expires_at = old_deadline and listing_expires_at = old_deadline;
  update public.listings set status = 'approved', updated_at = statement_timestamp()
    where owner_id = p_broker and status = 'needs_renewal'
      and launch_trial_expires_at = old_deadline and listing_expires_at = old_deadline;
  return new_deadline;
end;
$$;

revoke all on function public.extend_launch_broker_trial(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.extend_launch_broker_trial(uuid, timestamptz) to service_role;

-- Existing members with public listings start from the earliest recorded approval when available.
do $migration$
begin
  if to_regclass('public.listing_audit_events') is not null then
    execute $backfill$
      update public.launch_broker_imports b
      set trial_started_at = a.first_approval, trial_expires_at = a.first_approval + interval '90 days'
      from (
        select owner_id, min(occurred_at) as first_approval
        from public.listing_audit_events
        where new_status = 'approved' and event_type in ('status_changed', 'created')
        group by owner_id
      ) a
      where b.broker_id = a.owner_id and b.trial_started_at is null
        and exists (select 1 from public.listings l where l.owner_id = b.broker_id and l.status = 'approved')
        and not exists (select 1 from public.profiles p where p.id = b.broker_id and p.professional_plan is not null);
    $backfill$;
  end if;
end;
$migration$;

update public.launch_broker_imports b
set trial_started_at = statement_timestamp(), trial_expires_at = statement_timestamp() + interval '90 days'
where b.trial_started_at is null
  and exists (select 1 from public.listings l where l.owner_id = b.broker_id and l.status = 'approved')
  and not exists (select 1 from public.profiles p where p.id = b.broker_id and p.professional_plan is not null);

set local request.jwt.claim.role = 'service_role';

update public.listings l
set listing_expires_at = b.trial_expires_at, launch_trial_expires_at = b.trial_expires_at
from public.launch_broker_imports b
where l.owner_id = b.broker_id and b.trial_expires_at is not null
  and l.status = 'approved' and l.launch_trial_expires_at is null
  and l.publication_kind is distinct from 'avulso'
  and not exists (select 1 from public.profiles p where p.id = b.broker_id and p.professional_plan is not null);

-- A paid plan ends the trial expiry on listings it now covers.
create or replace function public.clear_launch_trial_on_plan_activation()
returns trigger language plpgsql security definer
set search_path = ''
as $$
begin
  if old.professional_plan is null and new.professional_plan is not null then
    update public.listings
      set launch_trial_expires_at = null,
          listing_expires_at = statement_timestamp() + interval '30 days'
      where owner_id = new.id and status = 'approved'
        and launch_trial_expires_at is not null and listing_expires_at = launch_trial_expires_at;
  end if;
  return new;
end;
$$;
revoke all on function public.clear_launch_trial_on_plan_activation() from public, anon, authenticated;
drop trigger if exists clear_launch_trial_on_plan_activation on public.profiles;
create trigger clear_launch_trial_on_plan_activation
  after update of professional_plan on public.profiles
  for each row execute function public.clear_launch_trial_on_plan_activation();

commit;
