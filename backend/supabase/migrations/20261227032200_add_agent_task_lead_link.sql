alter table public.agent_tasks
  add column if not exists lead_id uuid references public.leads(id) on delete set null;

create index if not exists agent_tasks_lead_id_idx
  on public.agent_tasks(lead_id);
