create table if not exists public.search_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  mode text not null check (mode in ('phrase', 'filters')),
  outcome text not null check (outcome in ('results', 'empty', 'error')),
  result_count integer,
  check (
    (outcome = 'error' and result_count is null) or
    (outcome = 'empty' and result_count is not null and result_count = 0) or
    (outcome = 'results' and result_count is not null and result_count > 0)
  )
);

alter table public.search_events add column if not exists search_details jsonb;

create index if not exists search_events_created_at_idx on public.search_events(created_at desc);
alter table public.search_events enable row level security;
revoke all on public.search_events from public, anon, authenticated;
grant select on public.search_events to authenticated;
grant insert on public.search_events to service_role;

drop policy if exists "Admins can read search events" on public.search_events;
create policy "Admins can read search events"
on public.search_events for select to authenticated
using (exists (
  select 1 from public.profiles
  where profiles.id = auth.uid() and profiles.role = 'admin'
));
