-- ============================================================
-- KIKI KREATOR - JASA DESAIN: ORDERING, CALENDAR & PRIVATE PORTAL
-- Additive migration. Does not modify Kelas Desain tables.
-- ============================================================

begin;

alter table public.design_packages
  add column if not exists additional_revision_fee bigint not null default 0 check (additional_revision_fee >= 0);

create table if not exists public.design_team_members (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  display_name text not null,
  specialties text[] not null default '{}',
  public_bio text not null default '',
  is_public boolean not null default true,
  is_active boolean not null default true,
  max_concurrent_projects integer not null default 2 check (max_concurrent_projects between 1 and 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint design_team_members_name_not_blank check (length(trim(display_name)) > 0)
);

create table if not exists public.design_service_settings (
  id boolean primary key default true check (id = true),
  dp_percentage numeric(5,2) not null default 50 check (dp_percentage > 0 and dp_percentage < 100),
  public_calendar_days integer not null default 60 check (public_calendar_days between 14 and 180),
  updated_at timestamptz not null default now()
);
insert into public.design_service_settings (id, dp_percentage, public_calendar_days)
values (true, 50, 60)
on conflict (id) do nothing;

create table if not exists public.design_calendar_capacity (
  work_date date primary key,
  total_slots integer not null check (total_slots >= 0 and total_slots <= 500),
  note_internal text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.design_order_requests (
  id uuid primary key default gen_random_uuid(),
  request_no text not null unique default (
    'REQ-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
  ),
  service_id uuid not null references public.design_services(id) on delete restrict,
  package_id uuid references public.design_packages(id) on delete set null,
  pricing_mode text not null default 'fixed' check (pricing_mode in ('fixed', 'custom')),
  service_name_snapshot text not null,
  package_name_snapshot text not null default 'Custom Quotation',
  price_snapshot bigint check (price_snapshot is null or price_snapshot >= 0),
  output_summary_snapshot text not null default '',
  estimated_days_snapshot integer not null default 0 check (estimated_days_snapshot >= 0),
  free_revision_count_snapshot integer not null default 0 check (free_revision_count_snapshot >= 0),
  additional_revision_fee_snapshot bigint not null default 0 check (additional_revision_fee_snapshot >= 0),
  customer_name text not null,
  whatsapp_number text not null,
  whatsapp_normalized text not null,
  customer_email text,
  business_name text,
  brief jsonb not null default '{}'::jsonb,
  reference_links text[] not null default '{}',
  preferred_start_date date,
  preferred_designer_id uuid references public.design_team_members(id) on delete set null,
  admin_note text not null default '',
  submission_ip_hash text,
  status text not null default 'submitted' check (status in ('submitted', 'reviewed', 'accepted', 'rejected', 'converted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint design_order_requests_customer_name_not_blank check (length(trim(customer_name)) >= 2),
  constraint design_order_requests_phone_not_blank check (length(trim(whatsapp_normalized)) >= 9),
  constraint design_order_requests_brief_object check (jsonb_typeof(brief) = 'object'),
  constraint design_order_requests_pricing_consistency check (
    (pricing_mode = 'fixed' and package_id is not null and price_snapshot is not null)
    or (pricing_mode = 'custom' and package_id is null)
  )
);

create table if not exists public.design_orders (
  id uuid primary key default gen_random_uuid(),
  project_code text not null unique default (
    'KKD-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
  ),
  request_id uuid not null unique references public.design_order_requests(id) on delete restrict,
  customer_name text not null,
  whatsapp_number text not null,
  whatsapp_normalized text not null,
  customer_email text,
  business_name text,
  service_id uuid not null references public.design_services(id) on delete restrict,
  package_id uuid references public.design_packages(id) on delete set null,
  service_name_snapshot text not null,
  package_name_snapshot text not null,
  pricing_mode text not null check (pricing_mode in ('fixed', 'custom')),
  brief jsonb not null default '{}'::jsonb,
  output_summary_snapshot text not null default '',
  estimated_days_snapshot integer not null default 0,
  free_revision_count integer not null default 0,
  additional_revision_fee bigint not null default 0 check (additional_revision_fee >= 0),
  total_amount bigint not null check (total_amount >= 0),
  dp_percentage numeric(5,2) not null check (dp_percentage > 0 and dp_percentage < 100),
  dp_amount bigint not null check (dp_amount >= 0),
  final_amount bigint not null check (final_amount >= 0),
  amount_paid bigint not null default 0 check (amount_paid >= 0),
  assigned_designer_id uuid references public.design_team_members(id) on delete set null,
  requested_start_date date,
  start_date date,
  target_completion_date date,
  status text not null default 'waiting_dp_payment' check (status in (
    'waiting_dp_payment', 'scheduled', 'in_progress', 'waiting_customer_review',
    'revision', 'waiting_final_payment', 'waiting_final_delivery', 'completed', 'cancelled', 'on_hold'
  )),
  progress_percent integer not null default 0 check (progress_percent between 0 and 100),
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.design_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique default (
    'INV-KKD-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
  ),
  project_id uuid not null references public.design_orders(id) on delete cascade,
  invoice_type text not null check (invoice_type in ('dp', 'final', 'revision', 'additional')),
  description text not null default '',
  amount bigint not null check (amount >= 0),
  status text not null default 'unpaid' check (status in ('unpaid', 'proof_submitted', 'paid', 'rejected', 'void')),
  due_date date,
  payment_method text,
  payment_reference text,
  proof_path text,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.design_project_events (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.design_orders(id) on delete cascade,
  event_type text not null,
  title text not null,
  description text not null default '',
  event_date timestamptz not null default now(),
  visible_to_customer boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.design_revision_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.design_orders(id) on delete cascade,
  revision_number integer not null check (revision_number > 0),
  description text not null,
  attachment_paths text[] not null default '{}',
  additional_fee bigint not null default 0 check (additional_fee >= 0),
  status text not null default 'submitted' check (status in ('submitted', 'reviewed', 'in_progress', 'completed', 'rejected')),
  requested_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.design_invoices
  add column if not exists revision_request_id uuid references public.design_revision_requests(id) on delete set null;

create table if not exists public.design_project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.design_orders(id) on delete cascade,
  file_category text not null check (file_category in ('reference', 'preview', 'final', 'payment_proof', 'other')),
  file_name text not null,
  storage_path text not null,
  mime_type text not null default 'application/octet-stream',
  file_size bigint not null default 0 check (file_size >= 0),
  visible_to_customer boolean not null default false,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.design_project_access_sessions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.design_orders(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  ip_hash text,
  created_at timestamptz not null default now()
);

create table if not exists public.design_project_access_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  attempted_at timestamptz not null default now()
);

create index if not exists design_order_requests_status_created_idx on public.design_order_requests(status, created_at desc);
create index if not exists design_order_requests_ip_created_idx on public.design_order_requests(submission_ip_hash, created_at desc);
create index if not exists design_orders_designer_status_idx on public.design_orders(assigned_designer_id, status, start_date);
create index if not exists design_orders_calendar_idx on public.design_orders(start_date, target_completion_date, status);
create index if not exists design_invoices_project_created_idx on public.design_invoices(project_id, created_at desc);
create index if not exists design_events_project_date_idx on public.design_project_events(project_id, event_date desc);
create index if not exists design_revisions_project_date_idx on public.design_revision_requests(project_id, requested_at desc);
create index if not exists design_access_attempts_ip_date_idx on public.design_project_access_attempts(ip_hash, attempted_at desc);
create index if not exists design_access_sessions_project_expiry_idx on public.design_project_access_sessions(project_id, expires_at);

create or replace function public.set_design_order_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end;
$$;

drop trigger if exists design_order_requests_set_updated_at on public.design_order_requests;
create trigger design_order_requests_set_updated_at before update on public.design_order_requests
for each row execute function public.set_design_order_updated_at();
drop trigger if exists design_orders_set_updated_at on public.design_orders;
create trigger design_orders_set_updated_at before update on public.design_orders
for each row execute function public.set_design_order_updated_at();
drop trigger if exists design_invoices_set_updated_at on public.design_invoices;
create trigger design_invoices_set_updated_at before update on public.design_invoices
for each row execute function public.set_design_order_updated_at();

-- Create a project and its first DP invoice in one transaction.
-- Project code is generated only when the admin issues the DP invoice.
create or replace function public.create_design_project_from_request(
  p_request_id uuid,
  p_assigned_designer_id uuid default null,
  p_start_date date default null,
  p_target_completion_date date default null,
  p_total_amount bigint default null,
  p_admin_note text default '',
  p_output_summary text default null,
  p_estimated_days integer default null,
  p_free_revision_count integer default null,
  p_additional_revision_fee bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.design_order_requests%rowtype;
  v_project public.design_orders%rowtype;
  v_dp_percentage numeric(5,2);
  v_total_amount bigint;
  v_dp_amount bigint;
  v_designer_id uuid;
  v_invoice public.design_invoices%rowtype;
begin
  if not public.is_platform_admin() then
    raise exception 'Akses admin diperlukan.' using errcode = '42501';
  end if;

  select * into v_request from public.design_order_requests
  where id = p_request_id for update;
  if not found then raise exception 'Permintaan pesanan tidak ditemukan.'; end if;
  if v_request.status = 'converted' then raise exception 'Permintaan ini sudah menjadi proyek.'; end if;
  if v_request.status not in ('submitted', 'reviewed', 'accepted') then
    raise exception 'Status permintaan tidak dapat diproses.';
  end if;

  v_designer_id := coalesce(p_assigned_designer_id, v_request.preferred_designer_id);
  if v_designer_id is not null and not exists (
    select 1 from public.design_team_members where id = v_designer_id and is_active = true
  ) then raise exception 'Desainer tidak aktif atau tidak ditemukan.'; end if;

  select dp_percentage into v_dp_percentage from public.design_service_settings where id = true;
  v_dp_percentage := coalesce(v_dp_percentage, 50);
  v_total_amount := case when v_request.pricing_mode = 'custom' then p_total_amount else v_request.price_snapshot end;
  if v_total_amount is null or v_total_amount <= 0 then
    raise exception 'Harga final harus ditentukan sebelum invoice DP diterbitkan.';
  end if;
  if v_request.pricing_mode = 'custom' and (
    coalesce(p_estimated_days, 0) < 1
    or coalesce(p_free_revision_count, -1) < 0
    or coalesce(p_additional_revision_fee, -1) < 0
    or length(trim(coalesce(p_output_summary, ''))) = 0
  ) then raise exception 'Spesifikasi custom, estimasi, dan ketentuan revisi wajib dilengkapi.'; end if;
  if p_start_date is not null and p_target_completion_date is not null and p_target_completion_date < p_start_date then
    raise exception 'Tanggal selesai tidak boleh sebelum tanggal mulai.';
  end if;

  insert into public.design_orders (
    request_id, customer_name, whatsapp_number, whatsapp_normalized, customer_email, business_name,
    service_id, package_id, service_name_snapshot, package_name_snapshot, pricing_mode, brief,
    output_summary_snapshot, estimated_days_snapshot, free_revision_count, additional_revision_fee, total_amount,
    dp_percentage, dp_amount, final_amount, assigned_designer_id, requested_start_date,
    start_date, target_completion_date, status, admin_note
  ) values (
    v_request.id, v_request.customer_name, v_request.whatsapp_number, v_request.whatsapp_normalized,
    v_request.customer_email, v_request.business_name, v_request.service_id, v_request.package_id,
    v_request.service_name_snapshot, v_request.package_name_snapshot, v_request.pricing_mode,
    v_request.brief,
    coalesce(nullif(trim(p_output_summary), ''), v_request.output_summary_snapshot),
    coalesce(p_estimated_days, v_request.estimated_days_snapshot),
    coalesce(p_free_revision_count, v_request.free_revision_count_snapshot),
    coalesce(p_additional_revision_fee, v_request.additional_revision_fee_snapshot), v_total_amount, v_dp_percentage,
    round(v_total_amount * v_dp_percentage / 100)::bigint, v_total_amount,
    v_designer_id, v_request.preferred_start_date, p_start_date,
    p_target_completion_date, 'waiting_dp_payment', coalesce(p_admin_note, '')
  ) returning * into v_project;

  insert into public.design_invoices (project_id, invoice_type, description, amount, status, due_date)
  values (
    v_project.id, 'dp', 'Uang muka ' || v_dp_percentage || '% untuk ' || v_project.service_name_snapshot,
    v_project.dp_amount, 'unpaid', current_date + 3
  ) returning * into v_invoice;

  update public.design_order_requests set status = 'converted' where id = v_request.id;

  insert into public.design_project_events (project_id, event_type, title, description, visible_to_customer, created_by)
  values
    (v_project.id, 'invoice_issued', 'Invoice DP diterbitkan', 'Kode proyek telah dibuat. Silakan periksa invoice DP pada portal proyek.', true, auth.uid()),
    (v_project.id, 'project_created', 'Proyek dibuat', 'Pesanan telah dikonfirmasi oleh admin Kiki Kreator.', true, auth.uid());

  return jsonb_build_object(
    'project_id', v_project.id,
    'project_code', v_project.project_code,
    'invoice_id', v_invoice.id,
    'invoice_number', v_invoice.invoice_number,
    'dp_amount', v_project.dp_amount,
    'dp_percentage', v_dp_percentage
  );
end;
$$;

-- Public calendar exposes capacity only, never customer, project or designer identity.
create or replace function public.get_design_public_calendar(p_month date)
returns table (
  work_date date,
  total_slots integer,
  booked_slots integer,
  available_slots integer,
  availability_state text
)
language sql
stable
security definer
set search_path = public
as $$
  with days as (
    select generate_series(
      date_trunc('month', p_month)::date,
      (date_trunc('month', p_month) + interval '1 month - 1 day')::date,
      interval '1 day'
    )::date as day
  ), capacity as (
    select d.day,
      case
        when d.day < current_date then null
        when d.day > current_date + coalesce((select public_calendar_days from public.design_service_settings where id = true), 60) then null
        else c.total_slots::integer
      end as total
    from days d left join public.design_calendar_capacity c on c.work_date = d.day
  ), booked as (
    select c.day, count(o.id)::integer as booked
    from capacity c
    left join public.design_orders o
      on o.start_date <= c.day
      and o.target_completion_date >= c.day
      and o.status not in ('completed', 'cancelled')
    group by c.day
  )
  select c.day, coalesce(c.total, 0)::integer, b.booked,
    greatest(coalesce(c.total, 0) - b.booked, 0)::integer,
    case
      when c.total is null then 'not_set'
      when greatest(c.total - b.booked, 0) = 0 then 'full'
      when greatest(c.total - b.booked, 0) <= 1 then 'limited'
      else 'available'
    end
  from capacity c join booked b on b.day = c.day
  order by c.day;
$$;

-- Public designer directory exposes only approved public profile fields and aggregate availability.
create or replace function public.get_design_public_designers(p_work_date date default current_date)
returns table (
  designer_id uuid,
  display_name text,
  specialties text[],
  active_project_count integer,
  max_concurrent_projects integer,
  availability_state text
)
language sql
stable
security definer
set search_path = public
as $$
  select tm.id, tm.display_name, tm.specialties, count(o.id)::integer,
    tm.max_concurrent_projects,
    case
      when count(o.id) >= tm.max_concurrent_projects then 'full'
      when count(o.id) > 0 and count(o.id) >= tm.max_concurrent_projects - 1 then 'limited'
      else 'available'
    end
  from public.design_team_members tm
  left join public.design_orders o
    on o.assigned_designer_id = tm.id
    and o.start_date <= p_work_date
    and o.target_completion_date >= p_work_date
    and o.status not in ('completed', 'cancelled')
  where tm.is_active = true and tm.is_public = true
  group by tm.id, tm.display_name, tm.specialties, tm.max_concurrent_projects
  order by tm.display_name;
$$;

-- RLS: all private customer and financial records are server-mediated.
alter table public.design_team_members enable row level security;
alter table public.design_service_settings enable row level security;
alter table public.design_calendar_capacity enable row level security;
alter table public.design_order_requests enable row level security;
alter table public.design_orders enable row level security;
alter table public.design_invoices enable row level security;
alter table public.design_project_events enable row level security;
alter table public.design_revision_requests enable row level security;
alter table public.design_project_files enable row level security;
alter table public.design_project_access_sessions enable row level security;
alter table public.design_project_access_attempts enable row level security;

-- Drop/recreate policies to keep the migration safely repeatable.
drop policy if exists design_team_admin_all on public.design_team_members;
create policy design_team_admin_all on public.design_team_members for all to authenticated
using (public.is_platform_admin()) with check (public.is_platform_admin());
drop policy if exists design_team_self_read on public.design_team_members;
create policy design_team_self_read on public.design_team_members for select to authenticated
using (auth_user_id = auth.uid());

drop policy if exists design_settings_admin_all on public.design_service_settings;
create policy design_settings_admin_all on public.design_service_settings for all to authenticated
using (public.is_platform_admin()) with check (public.is_platform_admin());
drop policy if exists design_capacity_admin_all on public.design_calendar_capacity;
create policy design_capacity_admin_all on public.design_calendar_capacity for all to authenticated
using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists design_requests_admin_all on public.design_order_requests;
create policy design_requests_admin_all on public.design_order_requests for all to authenticated
using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists design_orders_admin_all on public.design_orders;
create policy design_orders_admin_all on public.design_orders for all to authenticated
using (public.is_platform_admin()) with check (public.is_platform_admin());
drop policy if exists design_orders_designer_read on public.design_orders;
create policy design_orders_designer_read on public.design_orders for select to authenticated
using (exists (select 1 from public.design_team_members tm where tm.id = assigned_designer_id and tm.auth_user_id = auth.uid() and tm.is_active = true));

drop policy if exists design_invoices_admin_all on public.design_invoices;
create policy design_invoices_admin_all on public.design_invoices for all to authenticated
using (public.is_platform_admin()) with check (public.is_platform_admin());
drop policy if exists design_events_admin_all on public.design_project_events;
create policy design_events_admin_all on public.design_project_events for all to authenticated
using (public.is_platform_admin()) with check (public.is_platform_admin());
drop policy if exists design_events_designer_read on public.design_project_events;
create policy design_events_designer_read on public.design_project_events for select to authenticated
using (exists (select 1 from public.design_orders o join public.design_team_members tm on tm.id = o.assigned_designer_id where o.id = project_id and tm.auth_user_id = auth.uid() and tm.is_active = true));
drop policy if exists design_revisions_admin_all on public.design_revision_requests;
create policy design_revisions_admin_all on public.design_revision_requests for all to authenticated
using (public.is_platform_admin()) with check (public.is_platform_admin());
drop policy if exists design_revisions_designer_read on public.design_revision_requests;
create policy design_revisions_designer_read on public.design_revision_requests for select to authenticated
using (exists (select 1 from public.design_orders o join public.design_team_members tm on tm.id = o.assigned_designer_id where o.id = project_id and tm.auth_user_id = auth.uid() and tm.is_active = true));
drop policy if exists design_files_admin_all on public.design_project_files;
create policy design_files_admin_all on public.design_project_files for all to authenticated
using (public.is_platform_admin()) with check (public.is_platform_admin());
drop policy if exists design_files_designer_read on public.design_project_files;
create policy design_files_designer_read on public.design_project_files for select to authenticated
using (exists (select 1 from public.design_orders o join public.design_team_members tm on tm.id = o.assigned_designer_id where o.id = project_id and tm.auth_user_id = auth.uid() and tm.is_active = true));

-- Access sessions and attempt logs intentionally have no anon/authenticated policies.
revoke all on public.design_project_access_sessions from anon, authenticated;
revoke all on public.design_project_access_attempts from anon, authenticated;
revoke all on public.design_order_requests from anon, authenticated;
revoke all on public.design_orders from anon, authenticated;
revoke all on public.design_invoices from anon, authenticated;
revoke all on public.design_project_events from anon, authenticated;
revoke all on public.design_revision_requests from anon, authenticated;
revoke all on public.design_project_files from anon, authenticated;
revoke all on public.design_team_members from anon;
revoke all on public.design_service_settings from anon;
revoke all on public.design_calendar_capacity from anon, authenticated;

grant select, insert, update, delete on public.design_team_members to authenticated;
grant select, insert, update, delete on public.design_service_settings to authenticated;
grant select, insert, update, delete on public.design_calendar_capacity to authenticated;
grant select, insert, update, delete on public.design_order_requests to authenticated;
grant select, insert, update, delete on public.design_orders to authenticated;
grant select, insert, update, delete on public.design_invoices to authenticated;
grant select, insert, update, delete on public.design_project_events to authenticated;
grant select, insert, update, delete on public.design_revision_requests to authenticated;
grant select, insert, update, delete on public.design_project_files to authenticated;

-- Private storage is accessed only through authenticated server routes/service role.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('design-project-private', 'design-project-private', false, 26214400,
  array['image/jpeg','image/png','image/webp','application/pdf','application/zip','application/octet-stream','application/postscript','image/vnd.adobe.photoshop','application/illustrator'])
on conflict (id) do update set public = false, file_size_limit = 26214400,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf','application/zip','application/octet-stream','application/postscript','image/vnd.adobe.photoshop','application/illustrator'];

-- No anon storage policy is created. Admin/designer access will be handled by server-side signed URLs.

revoke all on function public.get_design_public_calendar(date) from public;
revoke all on function public.get_design_public_designers(date) from public;
revoke all on function public.create_design_project_from_request(uuid, uuid, date, date, bigint, text, text, integer, integer, bigint) from public, anon;
grant execute on function public.get_design_public_calendar(date) to anon, authenticated;
grant execute on function public.get_design_public_designers(date) to anon, authenticated;
grant execute on function public.create_design_project_from_request(uuid, uuid, date, date, bigint, text, text, integer, integer, bigint) to authenticated;

commit;
