begin;

create table public.broker_portfolios (
  slug text primary key,
  display_name text not null,
  creci text,
  catalog_url text not null unique,
  draft_rows jsonb not null,
  owner_id uuid unique references auth.users(id),
  claim_hash text unique,
  expires_at timestamptz,
  claimed_at timestamptz
);

alter table public.broker_portfolios enable row level security;
revoke all on public.broker_portfolios from anon, authenticated;
grant select, insert, update on public.broker_portfolios to service_role;

create table public.broker_portfolio_listings (
  portfolio_slug text not null references public.broker_portfolios(slug),
  listing_id uuid primary key references public.listings(id) on delete cascade,
  source_url text not null unique
);
alter table public.broker_portfolio_listings enable row level security;
revoke all on public.broker_portfolio_listings from anon, authenticated;
grant select, insert on public.broker_portfolio_listings to service_role;

create table public.broker_claim_attempts (
  state_hash text primary key,
  claim_hash text not null,
  email text not null,
  verifier jsonb not null,
  expires_at timestamptz not null
);
alter table public.broker_claim_attempts enable row level security;
revoke all on public.broker_claim_attempts from anon, authenticated;
grant select, insert, update, delete on public.broker_claim_attempts to service_role;

create function public.prepare_broker_portfolio(p_slug text, p_name text, p_catalog text, p_rows jsonb, p_creci text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.broker_portfolios (slug, display_name, catalog_url, draft_rows, creci)
  values (p_slug, p_name, p_catalog, p_rows, p_creci)
  on conflict (slug) do update set display_name = excluded.display_name,
    draft_rows = excluded.draft_rows, creci = excluded.creci
  where broker_portfolios.owner_id is null
    and broker_portfolios.catalog_url = excluded.catalog_url;
  if not found then
    raise exception 'Vitrine já vinculada ou fonte diferente';
  end if;
end;
$$;

create function public.broker_claim_needs_password(p_user uuid)
returns boolean language sql security definer set search_path = '' as $$
  select nullif(encrypted_password, '') is null
  from auth.users where id = p_user and email_confirmed_at is not null;
$$;

create function public.claim_broker_portfolio(p_hash text, p_user uuid, p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  portfolio public.broker_portfolios%rowtype;
  account public.profiles%rowtype;
begin
  select * into portfolio from public.broker_portfolios
  where claim_hash = p_hash and owner_id is null and expires_at > now()
  for update;
  if not found then raise exception 'Convite inválido ou expirado'; end if;

  perform 1 from auth.users
  where id = p_user and lower(email) = lower(p_email) and email_confirmed_at is not null;
  if not found then raise exception 'E-mail não confirmado'; end if;

  insert into public.profiles (id, email, full_name, account_type)
  values (p_user, p_email, portfolio.display_name, 'particular')
  on conflict (id) do nothing;
  select * into account from public.profiles where id = p_user for update;
  if account.role <> 'owner' or account.account_type = 'imobiliaria' then
    raise exception 'Use uma conta pessoal de corretor';
  end if;

  with prepared as materialized (
    select gen_random_uuid() as listing_id, row_data.*
    from jsonb_to_recordset(portfolio.draft_rows) as row_data(
      "sourceUrl" text, title text, "propertyType" text, transaction text, price integer, bedrooms integer,
      bathrooms integer, parking integer, "areaSqm" numeric, city text, neighborhood text,
      description text, images text[]
    )
  ), created as (
    insert into public.listings (
      id, owner_id, title, slug, property_type, transaction, price, bedrooms, bathrooms,
      parking, area_sqm, location, neighborhood, description, images, status
    )
    select listing_id, p_user, title, portfolio.slug || '-' || listing_id::text,
      "propertyType", transaction, price, coalesce(bedrooms, 0), coalesce(bathrooms, 0),
      coalesce(parking, 0), "areaSqm", city, neighborhood, description, images, 'draft'
    from prepared
    returning id
  )
  insert into public.broker_portfolio_listings (portfolio_slug, listing_id, source_url)
  select portfolio.slug, created.id, prepared."sourceUrl"
  from created join prepared on prepared.listing_id = created.id;

  update public.broker_portfolios set owner_id = p_user, claimed_at = now(), claim_hash = null
  where slug = portfolio.slug;
end;
$$;

revoke execute on function public.prepare_broker_portfolio(text,text,text,jsonb,text),
  public.broker_claim_needs_password(uuid), public.claim_broker_portfolio(text,uuid,text)
  from public, anon, authenticated;
grant execute on function public.prepare_broker_portfolio(text,text,text,jsonb,text),
  public.broker_claim_needs_password(uuid), public.claim_broker_portfolio(text,uuid,text)
  to service_role;

commit;
