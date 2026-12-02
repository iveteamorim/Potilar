begin;

create table if not exists public.broker_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 100),
  body text not null check (char_length(body) between 1 and 1500),
  created_at timestamptz not null default now()
);
create table if not exists public.broker_notification_reads (
  user_id uuid not null references auth.users(id) on delete cascade,
  notification_id text not null check (char_length(notification_id) <= 120),
  primary key (user_id, notification_id)
);

alter table public.broker_announcements enable row level security;
alter table public.broker_notification_reads enable row level security;
revoke all on public.broker_announcements, public.broker_notification_reads from public, anon, authenticated;
grant select, insert on public.broker_announcements to service_role;
grant insert, select on public.broker_notification_reads to authenticated;
drop policy if exists broker_notification_reads_own on public.broker_notification_reads;
create policy broker_notification_reads_own on public.broker_notification_reads to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.get_broker_notifications(p_limit integer default 50)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with account as (
    select p.id, u.created_at
    from public.profiles p join auth.users u on u.id = p.id
    where p.id = auth.uid() and p.role = 'owner' and (
      p.account_type in ('corretor', 'imobiliaria')
      or u.raw_app_meta_data -> 'potilar_prepared_broker' = 'true'::jsonb
      or (u.email ~ '^corretor\.[a-f0-9]{12}@acesso\.potilar\.com\.br$'
        and u.raw_user_meta_data -> 'admin_corretor' = 'true'::jsonb)
      or exists (select 1 from public.broker_portfolios b where b.owner_id = p.id)
    )
  ), notices as (
    select 'admin:' || a.id::text as id, a.title, a.body, '/mi-cuenta/notificacoes'::text as href,
      a.created_at as at, false as already_read
    from public.broker_announcements a cross join account p where a.created_at >= p.created_at
    union all
    select 'review:' || e.id::text,
      case e.new_status when 'approved' then 'Anúncio aprovado' else 'Anúncio recusado' end,
      coalesce(e.listing_title, l.title), '/mi-cuenta/editar/' || l.id::text, e.occurred_at, false
    from public.listing_audit_events e join account a on e.owner_id = a.id
      join public.listings l on l.id = e.listing_id and l.owner_id = a.id
    where e.occurred_at >= now() - interval '30 days' and e.event_type = 'status_changed'
      and e.new_status in ('approved','rejected')
    union all
    select 'chat:' || m.id::text, 'Nova mensagem', l.title,
      '/mi-cuenta/mensagens?chat=' || c.id::text, m.created_at, m.read_at is not null
    from public.chat_messages m join public.chat_conversations c on c.id = m.conversation_id
      join account a on c.listing_owner_id = a.id or c.seeker_user_id = a.id
      join public.listings l on l.id = c.listing_id
    where m.sender_user_id <> a.id and m.created_at >= now() - interval '30 days'
    union all
    select 'expiry:' || l.id::text || ':' || extract(epoch from l.listing_expires_at)::bigint::text,
      'Anúncio perto do vencimento', l.title, '/mi-cuenta?secao=anuncios', l.listing_expires_at - interval '7 days', false
    from public.listings l join account a on l.owner_id = a.id
    where l.status = 'approved' and l.listing_expires_at between now() and now() + interval '7 days'
    union all
    select 'trial:' || extract(epoch from t.trial_expires_at)::bigint::text,
      'Seu período gratuito vai terminar', 'Consulte os planos da PotiLar.', '/planos',
      t.trial_expires_at - interval '7 days', false
    from public.launch_broker_imports t join account a on t.broker_id = a.id
      join public.profiles p on p.id = a.id and p.professional_plan is null
    where t.trial_expires_at between now() and now() + interval '7 days'
  ), with_reads as (
    select n.id, n.title, n.body, n.href, n.at,
      n.already_read or r.notification_id is not null as read
    from notices n left join public.broker_notification_reads r
      on r.user_id = auth.uid() and r.notification_id = n.id
  )
  select jsonb_build_object(
    'unread', (select count(*) from with_reads where not read),
    'unread_messages', (
      select count(*) from public.chat_messages m
      join public.chat_conversations c on c.id = m.conversation_id
      join account a on c.listing_owner_id = a.id or c.seeker_user_id = a.id
      where m.sender_user_id <> a.id and m.read_at is null
    ) + (
      select count(*) from public.listing_messages m join account a on m.listing_owner_id = a.id
      where m.sender_user_id is distinct from a.id and m.read_at is null
    ),
    'items', coalesce((select jsonb_agg(to_jsonb(n) order by n.at desc, n.id)
      from (select * from with_reads order by at desc, id limit least(greatest(coalesce(p_limit, 50), 0), 100)) n), '[]'::jsonb)
  );
$$;

revoke all on function public.get_broker_notifications(integer) from public, anon;
grant execute on function public.get_broker_notifications(integer) to authenticated;
commit;
