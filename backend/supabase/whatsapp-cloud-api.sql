-- PANNU AI WhatsApp Cloud API support
-- Run in the dedicated PANNU AI Supabase project only.
alter table public.agent_outreach
  add column if not exists contact_opt_in boolean not null default false,
  add column if not exists provider_message_id text;

create table if not exists public.agent_whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  provider_message_id text unique,
  customer_phone text not null,
  message_text text not null default '',
  direction text not null check (direction in ('inbound','outbound')),
  status text not null default 'received',
  created_at timestamptz not null default now()
);
alter table public.agent_whatsapp_messages enable row level security;
drop policy if exists "PANNU admins view WhatsApp messages" on public.agent_whatsapp_messages;
create policy "PANNU admins view WhatsApp messages"
on public.agent_whatsapp_messages for select to authenticated
using (public.is_pannu_admin());
revoke all on public.agent_whatsapp_messages from anon;
grant select on public.agent_whatsapp_messages to authenticated;
grant select, insert, update on public.agent_whatsapp_messages to service_role;
grant select, update on public.agent_outreach to service_role;
