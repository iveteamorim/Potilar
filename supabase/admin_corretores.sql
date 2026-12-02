-- Roster of broker accounts created by an admin before they receive a login.
-- Apply in the Supabase SQL editor. The app reads and writes this table with the service role.

create table if not exists public.admin_corretores (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  creci text,
  phone text,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete set null,
  login_email text,
  access_granted_at timestamptz,
  constraint admin_corretores_name_len check (char_length(trim(full_name)) >= 2)
);

create index if not exists admin_corretores_created_idx
on public.admin_corretores (created_at desc);

alter table public.admin_corretores enable row level security;

revoke all on public.admin_corretores from anon, authenticated;
