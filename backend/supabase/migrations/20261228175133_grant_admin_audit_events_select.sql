-- Allow signed-in admins to read audit history while preserving admin-only RLS.
-- Anonymous users receive no table privileges.
revoke all on table public.audit_events from anon;
grant select on table public.audit_events to authenticated;
