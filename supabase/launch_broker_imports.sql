begin;

create table if not exists public.launch_broker_imports (
  broker_id uuid unique references public.profiles(id) on delete set null,
  seat smallint primary key check (seat between 1 and 20),
  imported smallint not null default 0 check (imported between 0 and 20)
);
alter table public.launch_broker_imports enable row level security;
revoke all on public.launch_broker_imports from anon, authenticated;

create table if not exists public.launch_broker_imported_listings (
  listing_id uuid primary key references public.listings(id) on delete cascade
);
alter table public.launch_broker_imported_listings enable row level security;
revoke all on public.launch_broker_imported_listings from anon, authenticated;

create or replace function public.import_launch_broker_listings(p_broker uuid, p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_kind text;
  used_slots integer;
  next_seat integer;
  inserted_count integer := 0;
  new_id uuid;
  slot_limit constant integer := 20;
  item public.listings%rowtype;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 120 then
    raise exception 'INVALID_IMPORT_BATCH';
  end if;

  select account_type into account_kind from public.profiles where id = p_broker;
  if account_kind is distinct from 'corretor' then
    return null;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(7020, 20);
  select imported into used_slots from public.launch_broker_imports where broker_id = p_broker;
  if not found then
    select coalesce(max(seat), 0) + 1 into next_seat from public.launch_broker_imports;
    if next_seat > slot_limit then return null; end if;
    select least(slot_limit, count(distinct l.id)) into used_slots
    from public.listings l
    join jsonb_populate_recordset(null::public.listings, p_rows) incoming
      on lower(trim(l.title)) = lower(trim(incoming.title))
      and l.property_type = incoming.property_type and l.transaction = incoming.transaction
      and (lower(trim(l.location)) = lower(trim(incoming.location)) or l.description = incoming.description)
    where l.owner_id = p_broker;
  end if;

  for item in select * from jsonb_populate_recordset(null::public.listings, p_rows) loop
    exit when used_slots + inserted_count >= slot_limit;

    if exists (
      select 1 from public.listings l
      where l.owner_id = p_broker
        and lower(trim(l.title)) = lower(trim(item.title))
        and l.property_type = item.property_type and l.transaction = item.transaction
        and (lower(trim(l.location)) = lower(trim(item.location)) or l.description = item.description)
    ) then
      continue;
    end if;

    insert into public.listings (owner_id, title, slug, property_type, transaction, price,
      bedrooms, bathrooms, parking, area_sqm, location, neighborhood, lat, lng, description,
      features, images, contact_name, contact_phone, contact_whatsapp, contact_email,
      contact_methods, status, payment_status, publication_kind)
    values (p_broker, item.title, item.slug, item.property_type, item.transaction, item.price,
      item.bedrooms, item.bathrooms, item.parking, item.area_sqm, item.location, item.neighborhood,
      item.lat, item.lng, item.description, item.features, item.images, item.contact_name,
      item.contact_phone, item.contact_whatsapp, item.contact_email, item.contact_methods,
      'pending', 'not_required', 'free')
    returning id into new_id;

    insert into public.launch_broker_imported_listings (listing_id) values (new_id);
    inserted_count := inserted_count + 1;
  end loop;

  if next_seat is not null and inserted_count > 0 then
    insert into public.launch_broker_imports (broker_id, seat, imported)
    values (p_broker, next_seat, used_slots + inserted_count);
  elsif inserted_count > 0 then
    update public.launch_broker_imports set imported = imported + inserted_count where broker_id = p_broker;
  end if;

  return jsonb_build_object('imported', inserted_count, 'remaining', slot_limit - used_slots - inserted_count);
end;
$$;

revoke all on function public.import_launch_broker_listings(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.import_launch_broker_listings(uuid, jsonb) to service_role;

create or replace function public.guard_launch_listing_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  covered_limit integer;
  published_count integer;
begin
  if new.status is distinct from 'approved' or old.status = 'approved' or not exists (
    select 1 from public.launch_broker_imported_listings where listing_id = new.id
  ) then
    return new;
  end if;

  if new.payment_status = 'confirmed' and new.payment_confirmed_at is not null then return new; end if;

  perform pg_catalog.pg_advisory_xact_lock(7021, pg_catalog.hashtext(new.owner_id::text));
  select public.get_professional_listing_limit(professional_plan, account_type)
    into covered_limit from public.profiles where id = new.owner_id;

  select count(*) into published_count from public.listings
    where owner_id = new.owner_id and status = 'approved'
      and publication_kind is distinct from 'avulso';

  if published_count >= covered_limit then
    raise exception 'LAUNCH_REVIEW_PUBLICATION_LIMIT';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_launch_listing_approval() from public, anon, authenticated;
drop trigger if exists launch_listing_approval_guard on public.listings;
create trigger launch_listing_approval_guard
before update of status on public.listings
for each row execute function public.guard_launch_listing_approval();

commit;
