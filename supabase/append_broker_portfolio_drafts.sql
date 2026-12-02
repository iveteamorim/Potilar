begin;
create or replace function public.append_broker_portfolio_drafts(p_slug text, p_rows jsonb)
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  previous jsonb;
  added jsonb;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 120 then
    raise exception 'Invalid draft batch';
  end if;
  select draft_rows into strict previous from public.broker_portfolios
    where slug = p_slug and owner_id is null for update;

  select coalesce(jsonb_agg(candidate.row order by candidate.position), '[]'::jsonb) into added
  from (
    select distinct on (item->>'sourceUrl') item as row, position
    from jsonb_array_elements(p_rows) with ordinality as input(item, position)
    where not exists (
      select 1 from jsonb_array_elements(previous) existing
      where existing->>'sourceUrl' = item->>'sourceUrl'
    )
    order by item->>'sourceUrl', position
  ) candidate;
  select coalesce(jsonb_agg(item order by position), '[]'::jsonb) into added
    from jsonb_array_elements(added) with ordinality as input(item, position)
    where position <= greatest(0, 120 - jsonb_array_length(previous));
  update public.broker_portfolios set draft_rows = previous || added
    where slug = p_slug and owner_id is null;
  return jsonb_array_length(added);
end;
$$;
revoke all on function public.append_broker_portfolio_drafts(text, jsonb) from public, anon, authenticated;
grant execute on function public.append_broker_portfolio_drafts(text, jsonb) to service_role;
commit;
