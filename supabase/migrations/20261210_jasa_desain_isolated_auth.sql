-- KIKI KREATOR - JASA DESAIN: ISOLATED STAFF AUTHENTICATION AND RLS
-- Additive migration. It does not alter Kelas Desain users, roles, policies or sessions.
-- Jasa Desain uses a separate auth cookie (kiki_design_auth) and its own staff registry.

begin;

create table if not exists public.jasa_design_staff (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'designer')),
  display_name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint jasa_design_staff_name_not_blank check (length(trim(display_name)) >= 2)
);

create index if not exists jasa_design_staff_role_active_idx
  on public.jasa_design_staff(role, is_active);

alter table public.jasa_design_staff enable row level security;

create or replace function public.is_jasa_design_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.jasa_design_staff s
    where s.user_id = auth.uid()
      and s.role = 'admin'
      and s.is_active = true
  );
$$;

create or replace function public.is_jasa_design_designer()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.jasa_design_staff s
    where s.user_id = auth.uid()
      and s.role = 'designer'
      and s.is_active = true
  );
$$;

revoke all on function public.is_jasa_design_admin() from public;
revoke all on function public.is_jasa_design_designer() from public;
grant execute on function public.is_jasa_design_admin() to anon, authenticated;
grant execute on function public.is_jasa_design_designer() to authenticated;

revoke all on public.jasa_design_staff from anon, authenticated;
grant select, insert, update, delete on public.jasa_design_staff to authenticated;

drop policy if exists jasa_design_staff_self_read on public.jasa_design_staff;
create policy jasa_design_staff_self_read
on public.jasa_design_staff for select to authenticated
using (user_id = auth.uid());

drop policy if exists jasa_design_staff_admin_all on public.jasa_design_staff;
create policy jasa_design_staff_admin_all
on public.jasa_design_staff for all to authenticated
using (public.is_jasa_design_admin())
with check (public.is_jasa_design_admin());

-- Public catalog reads remain public, while every write is restricted to the Jasa Desain admin registry.
drop policy if exists design_services_public_read on public.design_services;
create policy design_services_public_read on public.design_services for select to anon, authenticated
using (is_active = true or public.is_jasa_design_admin());
drop policy if exists design_services_admin_write on public.design_services;
create policy design_services_admin_write on public.design_services for all to authenticated
using (public.is_jasa_design_admin()) with check (public.is_jasa_design_admin());

drop policy if exists design_packages_public_read on public.design_packages;
create policy design_packages_public_read on public.design_packages for select to anon, authenticated
using (
  (is_active = true and exists (
    select 1 from public.design_services s
    where s.id = design_packages.service_id and s.is_active = true
  )) or public.is_jasa_design_admin()
);
drop policy if exists design_packages_admin_write on public.design_packages;
create policy design_packages_admin_write on public.design_packages for all to authenticated
using (public.is_jasa_design_admin()) with check (public.is_jasa_design_admin());

-- Replace every Jasa Desain admin policy that previously depended on Kelas Desain's is_platform_admin().
drop policy if exists design_team_admin_all on public.design_team_members;
create policy design_team_admin_all on public.design_team_members for all to authenticated
using (public.is_jasa_design_admin()) with check (public.is_jasa_design_admin());
drop policy if exists design_team_self_read on public.design_team_members;
create policy design_team_self_read on public.design_team_members for select to authenticated
using (auth_user_id = auth.uid() and public.is_jasa_design_designer());

drop policy if exists design_settings_admin_all on public.design_service_settings;
create policy design_settings_admin_all on public.design_service_settings for all to authenticated
using (public.is_jasa_design_admin()) with check (public.is_jasa_design_admin());
drop policy if exists design_capacity_admin_all on public.design_calendar_capacity;
create policy design_capacity_admin_all on public.design_calendar_capacity for all to authenticated
using (public.is_jasa_design_admin()) with check (public.is_jasa_design_admin());

drop policy if exists design_requests_admin_all on public.design_order_requests;
create policy design_requests_admin_all on public.design_order_requests for all to authenticated
using (public.is_jasa_design_admin()) with check (public.is_jasa_design_admin());

drop policy if exists design_orders_admin_all on public.design_orders;
create policy design_orders_admin_all on public.design_orders for all to authenticated
using (public.is_jasa_design_admin()) with check (public.is_jasa_design_admin());
drop policy if exists design_orders_designer_read on public.design_orders;
create policy design_orders_designer_read on public.design_orders for select to authenticated
using (
  public.is_jasa_design_designer()
  and exists (
    select 1 from public.design_team_members tm
    where tm.id = assigned_designer_id and tm.auth_user_id = auth.uid() and tm.is_active = true
  )
);

drop policy if exists design_invoices_admin_all on public.design_invoices;
create policy design_invoices_admin_all on public.design_invoices for all to authenticated
using (public.is_jasa_design_admin()) with check (public.is_jasa_design_admin());

drop policy if exists design_events_admin_all on public.design_project_events;
create policy design_events_admin_all on public.design_project_events for all to authenticated
using (public.is_jasa_design_admin()) with check (public.is_jasa_design_admin());
drop policy if exists design_events_designer_read on public.design_project_events;
create policy design_events_designer_read on public.design_project_events for select to authenticated
using (
  public.is_jasa_design_designer()
  and exists (
    select 1 from public.design_orders o
    join public.design_team_members tm on tm.id = o.assigned_designer_id
    where o.id = project_id and tm.auth_user_id = auth.uid() and tm.is_active = true
  )
);

drop policy if exists design_revisions_admin_all on public.design_revision_requests;
create policy design_revisions_admin_all on public.design_revision_requests for all to authenticated
using (public.is_jasa_design_admin()) with check (public.is_jasa_design_admin());
drop policy if exists design_revisions_designer_read on public.design_revision_requests;
create policy design_revisions_designer_read on public.design_revision_requests for select to authenticated
using (
  public.is_jasa_design_designer()
  and exists (
    select 1 from public.design_orders o
    join public.design_team_members tm on tm.id = o.assigned_designer_id
    where o.id = project_id and tm.auth_user_id = auth.uid() and tm.is_active = true
  )
);

drop policy if exists design_files_admin_all on public.design_project_files;
create policy design_files_admin_all on public.design_project_files for all to authenticated
using (public.is_jasa_design_admin()) with check (public.is_jasa_design_admin());
drop policy if exists design_files_designer_read on public.design_project_files;
create policy design_files_designer_read on public.design_project_files for select to authenticated
using (
  public.is_jasa_design_designer()
  and exists (
    select 1 from public.design_orders o
    join public.design_team_members tm on tm.id = o.assigned_designer_id
    where o.id = project_id and tm.auth_user_id = auth.uid() and tm.is_active = true
  )
);


-- The project-creation RPC must verify the Jasa Desain admin role, not a Kelas Desain role.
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
  if not public.is_jasa_design_admin() then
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
revoke all on function public.create_design_project_from_request(uuid, uuid, date, date, bigint, text, text, integer, integer, bigint) from public, anon;
grant execute on function public.create_design_project_from_request(uuid, uuid, date, date, bigint, text, text, integer, integer, bigint) to authenticated;

commit;
