alter table public.agent_tasks
  add column if not exists opportunity_id uuid references public.opportunities(id) on delete set null,
  add column if not exists assigned_agent text not null default 'master_agent';

create index if not exists agent_tasks_opportunity_id_idx on public.agent_tasks(opportunity_id);
create index if not exists agent_tasks_assigned_agent_status_idx on public.agent_tasks(assigned_agent,status);
