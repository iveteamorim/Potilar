begin;

create or replace function public.get_account_paid_active_limit(plan_id text)
returns integer
language sql
immutable
as $$
  select case
    when plan_id = 'corretor' then 20
    when plan_id = 'imobiliaria' then 40
    when plan_id = 'plus' then 80
    else null
  end;
$$;

create or replace function public.get_professional_listing_limit(plan_id text, account_type text)
returns integer
language sql
immutable
as $$
  select coalesce(
    public.get_account_paid_active_limit(plan_id),
    public.get_account_free_active_limit(account_type)
  );
$$;

create or replace function public.clear_launch_trial_on_plan_activation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_expiry timestamptz := statement_timestamp() + interval '30 days';
  available integer;
begin
  if old.professional_plan is not null or new.professional_plan is null then return new; end if;

  update public.listings
    set launch_trial_expires_at = null, listing_expires_at = next_expiry
    where owner_id = new.id and status = 'approved'
      and launch_trial_expires_at is not null and listing_expires_at = launch_trial_expires_at;

  if new.professional_plan = 'corretor' then
    select greatest(0, public.get_account_paid_active_limit(new.professional_plan) - count(*))
      into available
      from public.listings where owner_id = new.id and status in ('approved', 'pending')
        and publication_kind is distinct from 'avulso';

    update public.listings l
      set status = 'approved', listing_expires_at = next_expiry,
          launch_trial_expires_at = null, updated_at = statement_timestamp()
      where l.id in (
        select id from public.listings
        where owner_id = new.id and status = 'needs_renewal'
          and launch_trial_expires_at is not null
          and listing_expires_at = launch_trial_expires_at
          and launch_trial_expires_at <= statement_timestamp()
        order by updated_at desc nulls last, id
        limit available
      )
      and l.status = 'needs_renewal' and l.listing_expires_at = l.launch_trial_expires_at;
  end if;
  return new;
end;
$$;

-- Give new cohorts exactly 90 days without changing dates already assigned.
do $migration$
declare
  trial_function regprocedure := to_regprocedure('public.set_launch_trial_listing_expiry()');
  definition text;
begin
  if trial_function is not null then
    definition := pg_get_functiondef(trial_function);
    if position('interval ''3 months''' in definition) > 0 then
      execute replace(definition, 'interval ''3 months''', 'interval ''90 days''');
    end if;
  end if;
end;
$migration$;

commit;

select public.get_account_paid_active_limit('corretor') as corretor_pago,
       public.get_account_free_active_limit('corretor') as corretor_gratis,
       public.get_account_paid_active_limit('imobiliaria') as imobiliaria,
       public.get_account_paid_active_limit('plus') as plus;
