-- PANNU AI Opportunity Finder: private cloud prospect tracker
-- Run only in the dedicated PANNU AI Supabase project.
-- Requires public.is_pannu_admin() from schema.sql and public.admin_users setup.

create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  business_name text not null check (char_length(business_name) between 2 and 120),
  contact_url text,
  source text not null default 'Other public source' check (char_length(source) between 2 and 80),
  status text not null default 'To review'
    check (status in ('To review','Qualified','Draft offer','Contacted with approval','Replied','Not suitable')),
  notes text not null default '' check (char_length(notes) <= 1200),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint opportunities_contact_url_valid check (
    contact_url is null or contact_url ~* '^https?://'
  )
);

alter table public.opportunities enable row level security;

drop policy if exists "Pannu admins manage opportunities" on public.opportunities;
create policy "Pannu admins manage opportunities" on public.opportunities
  for all to authenticated
  using (public.is_pannu_admin())
  with check (public.is_pannu_admin());

grant select, insert, update, delete on public.opportunities to authenticated;
-- The admin-chat Edge Function uses the service role to read this table.
grant select on public.opportunities to service_role;
