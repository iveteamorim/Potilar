-- Install before deploying the webhook. Only the server can apply verified payments.
begin;
create table if not exists public.listing_payment_receipts (
  payment_id text primary key,
  listing_id uuid not null,
  owner_id uuid not null,
  product text not null,
  days integer not null,
  applied_at timestamptz not null default now()
);
alter table public.listing_payment_receipts enable row level security;
revoke all on public.listing_payment_receipts from public, anon, authenticated;
grant select,insert on public.listing_payment_receipts to service_role;

create or replace function public.apply_listing_payment(
  p_payment_id text, p_listing_id uuid, p_owner_id uuid, p_product text,
  p_days integer, p_review boolean, p_highlight text
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  item public.listings%rowtype;
  stamp timestamptz := now();
  renewal boolean := p_product = 'listing_renewal';
begin
  if nullif(trim(p_payment_id),'') is null or p_days is null or p_days <= 0
    or p_product is null or p_product not in ('listing_renewal','listing_highlight','listing_publication','seasonal_listing')
    then raise exception 'invalid payment'; end if;

  insert into public.listing_payment_receipts(payment_id,listing_id,owner_id,product,days)
    values(p_payment_id,p_listing_id,p_owner_id,p_product,p_days)
    on conflict(payment_id) do nothing;
  if not found then
    if not exists(select 1 from public.listing_payment_receipts where payment_id=p_payment_id
      and listing_id=p_listing_id and owner_id=p_owner_id and product=p_product and days=p_days)
      then raise exception 'payment mismatch'; end if;
    return false;
  end if;

  select * into strict item from public.listings where id=p_listing_id and owner_id=p_owner_id for update;
  if p_product='listing_highlight' then
    if p_highlight is null or item.featured_plan is distinct from p_highlight then
      raise exception 'highlight changed';
    end if;
    update public.listings set featured_payment_status='confirmed',featured_starts_at=stamp,
      featured_expires_at=stamp+make_interval(days=>p_days),updated_at=stamp where id=p_listing_id;
  else
    update public.listings set payment_status='confirmed',payment_confirmed_at=stamp,
      payment_proof_sent_at=null, publication_kind='avulso', updated_at=stamp,
      listing_expires_at=(case when renewal then greatest(stamp,item.listing_expires_at) else stamp end)
        + make_interval(days=>p_days),
      status=case when item.status='rejected' then 'pending'
        when renewal and item.status in ('paused','needs_renewal') then 'approved'
        when renewal then item.status when p_review then 'pending' else 'approved' end
      where id=p_listing_id;
  end if;
  if not found then raise exception 'listing update failed'; end if;
  return true;
end;
$$;
revoke all on function public.apply_listing_payment(text,uuid,uuid,text,integer,boolean,text) from public, anon, authenticated;
grant execute on function public.apply_listing_payment(text,uuid,uuid,text,integer,boolean,text) to service_role;
commit;
