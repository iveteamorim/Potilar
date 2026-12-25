-- Apply after listing_capacity.sql. Direct browser inserts also pass this check.
create or replace function public.check_listing_photo_limit()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  photo_limit integer := 10;
begin
  if cardinality(new.images) <= 10 then
    return new;
  end if;

  -- Pending Pix uploads may be staged, but may not go live before confirmation.
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved')
    and new.publication_kind = 'avulso'
    and (new.is_paid is not true or new.payment_status is distinct from 'confirmed') then
    raise exception 'Confirme o pagamento antes de aprovar um anúncio avulso com mais de 10 fotos por imóvel.';
  end if;

  -- Keep existing galleries editable, including reordering and removing photos.
  if tg_op = 'UPDATE' then
    if new.owner_id is not distinct from old.owner_id and not exists (
      select unnest(new.images) except all select unnest(old.images)
    ) then
      return new;
    end if;
  end if;

  if exists (
    select 1 from public.profiles p
    where p.id = new.owner_id and p.account_type in ('corretor', 'imobiliaria')
      and (
        (new.publication_kind = 'plan' and p.professional_plan in ('corretor', 'imobiliaria', 'plus'))
        or (new.publication_kind = 'avulso' and new.is_paid and
          (new.payment_status = 'confirmed' or
           (new.payment_status = 'pix_pending' and new.status <> 'approved')))
      )
  ) then
    photo_limit := 15;
  end if;
  if cardinality(new.images) > photo_limit then
    raise exception 'Máximo de % fotos por anúncio.', photo_limit;
  end if;
  return new;
end;
$$;

drop trigger if exists listing_photo_limit on public.listings;
create trigger listing_photo_limit before insert or update of images, owner_id, status
on public.listings for each row execute function public.check_listing_photo_limit();
