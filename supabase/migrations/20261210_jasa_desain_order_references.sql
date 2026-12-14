-- Stage 2: store client location and private reference-file metadata.
-- Existing order requests are preserved; legacy rows receive an empty city.

begin;

alter table public.design_order_requests
  add column if not exists customer_city text not null default '';

alter table public.design_order_requests
  add column if not exists reference_files jsonb not null default '[]'::jsonb;

create table if not exists public.design_order_upload_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists design_order_upload_attempts_ip_created_idx
  on public.design_order_upload_attempts (ip_hash, created_at desc);

alter table public.design_order_upload_attempts enable row level security;
revoke all on public.design_order_upload_attempts from public, anon, authenticated;
grant all on public.design_order_upload_attempts to service_role;
grant usage, select on sequence public.design_order_upload_attempts_id_seq to service_role;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'design_order_requests_reference_files_array'
      and conrelid = 'public.design_order_requests'::regclass
  ) then
    alter table public.design_order_requests
      add constraint design_order_requests_reference_files_array
      check (jsonb_typeof(reference_files) = 'array');
  end if;
end $$;

comment on column public.design_order_requests.customer_city is
  'Kota atau kabupaten domisili klien yang mengajukan permintaan desain.';
comment on column public.design_order_requests.reference_files is
  'Metadata file referensi yang disimpan privat pada bucket design-project-private.';

commit;
