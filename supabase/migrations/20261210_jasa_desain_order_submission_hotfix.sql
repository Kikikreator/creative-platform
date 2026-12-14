-- Jasa Desain order submission compatibility fix.
-- Run AFTER 20261210_jasa_desain_orders_portal.sql.
-- Safe to rerun: only adds missing columns/indexes and keeps existing order data.

begin;

do $$
begin
  if to_regclass('public.design_order_requests') is null then
    raise exception 'Tabel public.design_order_requests belum ada. Jalankan supabase/migrations/20261210_jasa_desain_orders_portal.sql terlebih dahulu.';
  end if;
end $$;

alter table public.design_order_requests
  add column if not exists submission_ip_hash text;

alter table public.design_order_requests
  add column if not exists customer_city text not null default '';

alter table public.design_order_requests
  add column if not exists reference_links text[] not null default '{}';

alter table public.design_order_requests
  add column if not exists reference_files jsonb not null default '[]'::jsonb;

update public.design_order_requests
set reference_files = '[]'::jsonb
where reference_files is null;

alter table public.design_order_requests
  alter column reference_files set default '[]'::jsonb,
  alter column reference_files set not null;

create index if not exists design_order_requests_ip_created_idx
  on public.design_order_requests (submission_ip_hash, created_at desc);

create index if not exists design_order_requests_status_created_idx
  on public.design_order_requests (status, created_at desc);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'design_order_requests_reference_files_array'
      and conrelid = 'public.design_order_requests'::regclass
  ) then
    alter table public.design_order_requests
      add constraint design_order_requests_reference_files_array
      check (jsonb_typeof(reference_files) = 'array');
  end if;
end $$;

grant all on table public.design_order_requests to service_role;

-- Upload rate-limit table is also required by the private reference upload endpoint.
create table if not exists public.design_order_upload_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists design_order_upload_attempts_ip_created_idx
  on public.design_order_upload_attempts (ip_hash, created_at desc);

alter table public.design_order_upload_attempts enable row level security;
revoke all on public.design_order_upload_attempts from public, anon, authenticated;
grant all on table public.design_order_upload_attempts to service_role;
grant usage, select on sequence public.design_order_upload_attempts_id_seq to service_role;

-- Keep the reference bucket private; the server creates short-lived signed upload URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'design-project-private',
  'design-project-private',
  false,
  26214400,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']::text[]
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

commit;

-- Optional verification after execution:
-- select to_regclass('public.design_order_requests') as order_requests_table;
-- select column_name from information_schema.columns
-- where table_schema='public' and table_name='design_order_requests'
--   and column_name in ('submission_ip_hash','customer_city','reference_files');
