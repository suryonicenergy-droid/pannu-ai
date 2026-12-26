-- PANNU AI Agent Control foundation
-- Run in the dedicated PANNU AI Supabase project only.
-- This creates durable activity history, improvement proposals and admin chat history.
create table if not exists public.agent_activity (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null default 'note',
  summary text not null check (char_length(summary) between 2 and 500),
  details jsonb not null default '{}'::jsonb,
  result text,
  created_at timestamptz not null default now()
);

create table if not exists public.agent_proposals (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 160),
  description text not null check (char_length(description) between 5 and 3000),
  risk_level text not null default 'low' check (risk_level in ('low','medium','high')),
  status text not null default 'pending_approval'
    check (status in ('pending_approval','approved','rejected','implemented')),
  proposed_by text not null default 'admin',
  reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table if not exists public.agent_chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','assistant')),
  message text not null check (char_length(message) between 1 and 5000),
  created_at timestamptz not null default now()
);

alter table public.agent_activity enable row level security;
alter table public.agent_proposals enable row level security;
alter table public.agent_chat_messages enable row level security;

drop policy if exists "Pannu admins manage agent activity" on public.agent_activity;
create policy "Pannu admins manage agent activity" on public.agent_activity
  for all to authenticated using (public.is_pannu_admin())
  with check (public.is_pannu_admin());

drop policy if exists "Pannu admins manage agent proposals" on public.agent_proposals;
create policy "Pannu admins manage agent proposals" on public.agent_proposals
  for all to authenticated using (public.is_pannu_admin())
  with check (public.is_pannu_admin());

drop policy if exists "Pannu admins manage own agent chat" on public.agent_chat_messages;
create policy "Pannu admins manage own agent chat" on public.agent_chat_messages
  for all to authenticated using (user_id = auth.uid() and public.is_pannu_admin())
  with check (user_id = auth.uid() and public.is_pannu_admin());

grant select, insert, update, delete on public.agent_activity to authenticated;
grant select, insert, update, delete on public.agent_proposals to authenticated;
grant select, insert, update, delete on public.agent_chat_messages to authenticated;
