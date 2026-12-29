create table if not exists public.quote_documents (
  id uuid primary key default gen_random_uuid(),
  document_type text not null check (document_type in ('Quotation','Invoice','Pro forma invoice')),
  document_number text not null check (char_length(document_number) between 1 and 60),
  issue_date date not null default current_date,
  due_date date,
  business_name text not null check (char_length(business_name) between 1 and 160),
  business_info text not null default '' check (char_length(business_info) <= 1000),
  customer_name text not null check (char_length(customer_name) between 1 and 160),
  customer_info text not null default '' check (char_length(customer_info) <= 1000),
  currency text not null default 'INR' check (currency in ('INR','USD')),
  tax_percent numeric(5,2) not null default 0 check (tax_percent between 0 and 100),
  line_items jsonb not null check (jsonb_typeof(line_items) = 'array' and jsonb_array_length(line_items) between 1 and 100),
  subtotal_minor bigint not null check (subtotal_minor >= 0),
  tax_minor bigint not null check (tax_minor >= 0),
  total_minor bigint not null check (total_minor >= 0),
  terms text not null default '' check (char_length(terms) <= 4000),
  status text not null default 'draft' check (status in ('draft','approved','issued','void')),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (document_number, created_by)
);
alter table public.quote_documents enable row level security;
drop policy if exists "Pannu admins manage quote documents" on public.quote_documents;
create policy "Pannu admins manage quote documents" on public.quote_documents
 for all to authenticated using (public.is_pannu_admin()) with check (public.is_pannu_admin());
revoke all on public.quote_documents from anon;
grant select,insert,update,delete on public.quote_documents to authenticated;
create index if not exists quote_documents_created_at_idx on public.quote_documents(created_at desc);
