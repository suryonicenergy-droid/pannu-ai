-- Preserve the public evidence page and the time an admin verified a prospect.
-- Existing rows remain valid; these fields are nullable for legacy records.
alter table public.opportunities
  add column if not exists source_url text,
  add column if not exists verified_at timestamptz;

create index if not exists opportunities_source_url_idx
  on public.opportunities (source_url)
  where source_url is not null;
