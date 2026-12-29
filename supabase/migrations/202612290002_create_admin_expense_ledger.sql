-- PANNU AI admin-only business expense ledger.
create table if not exists public.expense_records (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null default current_date,
  category text not null check (char_length(category) between 2 and 60),
  description text not null check (char_length(description) between 3 and 500),
  vendor text not null default '' check (char_length(vendor) <= 160),
  amount_paise bigint not null check (amount_paise > 0),
  payment_method text not null default 'other' check (payment_method in ('cash','bank_transfer','upi','card','other')),
  reference text not null default '' check (char_length(reference) <= 160),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists expense_records_expense_date_idx on public.expense_records(expense_date desc);
create index if not exists expense_records_created_by_idx on public.expense_records(created_by);
alter table public.expense_records enable row level security;
drop policy if exists "Pannu admins manage expense records" on public.expense_records;
create policy "Pannu admins manage expense records" on public.expense_records for all to authenticated using (public.is_pannu_admin()) with check (public.is_pannu_admin());
revoke all on table public.expense_records from anon;
grant select, insert, update, delete on table public.expense_records to authenticated;
