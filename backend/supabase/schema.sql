-- PANNU AI: initial secure backend schema
-- Run this only in a NEW, dedicated PANNU AI Supabase project.
-- Never run it in SURYONIC ENERGY or CKT ENTERPRISES projects.

create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_pannu_admin()
returns boolean
language sql
stable
security invoker
set search_path = public
as $
  select exists (
    select 1 from public.admin_users
    where user_id = (select auth.uid())
  );
$;

grant execute on function public.is_pannu_admin() to authenticated;

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  client_name text not null check (char_length(client_name) between 2 and 100),
  email text not null check (char_length(email) <= 254),
  service text not null check (char_length(service) between 2 and 80),
  project_brief text not null check (char_length(project_brief) between 10 and 3000),
  budget_range text,
  source text not null default 'website',
  status text not null default 'new'
    check (status in ('new','reviewing','contacted','proposal_sent','won','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads(id) on delete set null,
  customer_name text not null,
  customer_email text not null,
  service text not null,
  scope text not null,
  agreed_amount_paise bigint check (agreed_amount_paise is null or agreed_amount_paise >= 0),
  currency text not null default 'INR' check (currency = 'INR'),
  status text not null default 'pending_review'
    check (status in ('pending_review','quoted','awaiting_payment','paid','in_progress','delivered','cancelled','refunded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payment_records (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  provider text not null,
  provider_order_id text unique,
  provider_payment_id text unique,
  amount_paise bigint not null check (amount_paise > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  status text not null default 'created'
    check (status in ('created','authorized','captured','failed','refunded')),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.agent_tasks (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  task_type text not null,
  instructions text not null,
  status text not null default 'awaiting_approval'
    check (status in ('awaiting_approval','approved','running','needs_review','completed','failed','cancelled')),
  output_summary text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
alter table public.leads enable row level security;
alter table public.orders enable row level security;
alter table public.payment_records enable row level security;
alter table public.agent_tasks enable row level security;
alter table public.audit_events enable row level security;

drop policy if exists "Pannu admins read own admin record" on public.admin_users;
create policy "Pannu admins read own admin record" on public.admin_users
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "Pannu admins manage leads" on public.leads;
create policy "Pannu admins manage leads" on public.leads
  for all to authenticated using (public.is_pannu_admin())
  with check (public.is_pannu_admin());

drop policy if exists "Pannu admins manage orders" on public.orders;
create policy "Pannu admins manage orders" on public.orders
  for all to authenticated using (public.is_pannu_admin())
  with check (public.is_pannu_admin());

drop policy if exists "Pannu admins read payments" on public.payment_records;
create policy "Pannu admins read payments" on public.payment_records
  for select to authenticated using (public.is_pannu_admin());

drop policy if exists "Pannu admins manage agent tasks" on public.agent_tasks;
create policy "Pannu admins manage agent tasks" on public.agent_tasks
  for all to authenticated using (public.is_pannu_admin())
  with check (public.is_pannu_admin());

drop policy if exists "Pannu admins read audit events" on public.audit_events;
create policy "Pannu admins read audit events" on public.audit_events
  for select to authenticated using (public.is_pannu_admin());

-- No anonymous direct table access is granted. Public intake goes through the
-- server-side Edge Function, which uses a server secret unavailable to browsers.
