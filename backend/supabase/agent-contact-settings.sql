-- PANNU AI private WhatsApp contact settings
-- Run only in the dedicated PANNU AI Supabase project.
-- Stores admin and business contact numbers; this does NOT enable WhatsApp API messaging.

create table if not exists public.agent_contact_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  admin_whatsapp text not null default '',
  business_whatsapp text not null default '',
  updated_at timestamptz not null default now(),
  constraint agent_contact_settings_admin_phone check (admin_whatsapp = '' or admin_whatsapp ~ '^[0-9]{10,15}$'),
  constraint agent_contact_settings_business_phone check (business_whatsapp = '' or business_whatsapp ~ '^[0-9]{10,15}$')
);

alter table public.agent_contact_settings enable row level security;
drop policy if exists "PANNU admins manage contact settings" on public.agent_contact_settings;
create policy "PANNU admins manage contact settings"
on public.agent_contact_settings for all to authenticated
using (public.is_pannu_admin())
with check (public.is_pannu_admin());

revoke all on public.agent_contact_settings from anon;
grant select, insert, update on public.agent_contact_settings to authenticated;
