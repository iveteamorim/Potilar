begin;

create table if not exists public.broker_account_handoffs (
  source_id uuid primary key,
  claim_hash text not null unique,
  expires_at timestamptz not null,
  recipient_id uuid unique,
  claimed_at timestamptz
);
alter table public.broker_account_handoffs enable row level security;
revoke all on public.broker_account_handoffs from public, anon, authenticated;
grant select, insert, update on public.broker_account_handoffs to service_role;

-- A verified recipient can complete their own CPF after claiming the professional account.
do $migration$
declare
  ddl text;
  marker constant text := 'if not public.is_valid_cpf(new.advertiser_document)';
begin
  select pg_get_functiondef('public.validate_profile_security()'::regprocedure) into ddl;
  if position('public.broker_account_handoffs' in ddl) = 0 then
    if position(marker in ddl) = 0 then raise exception 'Unexpected CPF validation'; end if;
    execute replace(ddl, marker, marker || '
      and not (
        new.advertiser_document is null and exists (
          select 1 from public.broker_account_handoffs h where h.recipient_id = new.id and h.claimed_at is not null
        )
      )');
  end if;
end;
$migration$;

create or replace function public.claim_broker_account_handoff(p_hash text, p_user uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  handoff public.broker_account_handoffs%rowtype;
  source public.profiles%rowtype;
  recipient public.profiles%rowtype;
  old_email text;
begin
  select * into strict handoff from public.broker_account_handoffs
    where claim_hash = p_hash and expires_at > statement_timestamp() and claimed_at is null for update;
  if handoff.source_id = p_user then raise exception 'SAME_ACCOUNT'; end if;

  perform 1 from auth.users
    where id = p_user and lower(email) = lower(p_email) and email_confirmed_at is not null
      and nullif(encrypted_password, '') is not null;
  if not found then raise exception 'UNVERIFIED_RECIPIENT'; end if;

  select lower(email) into strict old_email from auth.users where id = handoff.source_id;
  select * into strict source from public.profiles where id = handoff.source_id for update;
  if source.role <> 'owner' or source.account_type <> 'corretor'
    or source.public_slug is distinct from 'marcus-travassos-imoveis'
    or source.professional_plan is not null or source.advertiser_document is not null then raise exception 'UNEXPECTED_SOURCE'; end if;

  insert into public.profiles (id, email, full_name) values (p_user, p_email, source.full_name)
    on conflict (id) do nothing;
  select * into strict recipient from public.profiles where id = p_user for update;
  if recipient.role <> 'owner' or recipient.account_type <> 'particular'
    or recipient.public_slug is not null or recipient.professional_plan is not null
    or exists (select 1 from public.listings where owner_id = p_user)
    or exists (select 1 from public.broker_portfolios where owner_id = p_user)
  then raise exception 'RECIPIENT_ALREADY_HAS_PORTFOLIO'; end if;

  if (select count(*) from public.listings where owner_id = source.id) <> 20 then
    raise exception 'UNEXPECTED_LISTING_COUNT';
  end if;

  update public.broker_account_handoffs set recipient_id = p_user, claimed_at = statement_timestamp()
    where source_id = source.id;

  update public.profiles set account_type = 'particular', public_slug = null, creci = null,
    creci_verified = false, creci_verified_at = null, company_name = null, bio = null,
    profile_image_url = null, banner_image_url = null, phone = null, full_name = null,
    advertiser_document = null
    where id = source.id;

  update public.profiles set account_type = 'corretor', email = p_email, full_name = source.full_name,
    company_name = source.company_name, phone = source.phone, public_slug = source.public_slug,
    creci = source.creci, creci_verified = source.creci_verified, creci_verified_at = source.creci_verified_at,
    profile_image_url = source.profile_image_url, banner_image_url = source.banner_image_url,
    bio = source.bio, languages = source.languages
    where id = p_user;

  update public.listings set owner_id = p_user,
    contact_email = case when lower(trim(contact_email)) in (old_email, lower(trim(source.email))) then null else contact_email end,
    contact_methods = case when lower(trim(contact_email)) in (old_email, lower(trim(source.email)))
      then array_remove(contact_methods, 'email') else contact_methods end
    where owner_id = source.id;
  update public.launch_broker_imports set broker_id = p_user where broker_id = source.id;
end;
$$;
revoke all on function public.claim_broker_account_handoff(text, uuid, text) from public, anon, authenticated;
grant execute on function public.claim_broker_account_handoff(text, uuid, text) to service_role;

commit;
