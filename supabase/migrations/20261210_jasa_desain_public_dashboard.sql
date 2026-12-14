-- ============================================================
-- KIKI KREATOR - JASA DESAIN: PUBLIC DASHBOARD & SAFE ACTIVITY
-- Additive migration. Depends on the catalog and order portal migrations.
-- Does not expose customer identity, brief, invoice, project code, or files.
-- ============================================================

begin;

alter table public.design_orders
  add column if not exists show_in_public_activity boolean not null default false;

comment on column public.design_orders.show_in_public_activity is
  'Admin-controlled opt-in for showing a privacy-safe project summary on public Jasa Desain pages.';

create index if not exists design_orders_public_activity_idx
  on public.design_orders (show_in_public_activity, status, updated_at desc)
  where show_in_public_activity = true;

-- A single aggregate row for the public Jasa Desain home dashboard.
-- Only aggregate counts and the next available date are returned.
create or replace function public.get_design_public_summary()
returns table (
  active_service_count integer,
  available_designer_count integer,
  active_public_project_count integer,
  next_available_date date
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    (select count(*)::integer
       from public.design_services s
      where s.is_active = true) as active_service_count,
    (select count(*)::integer
       from public.get_design_public_designers(current_date) d
      where d.availability_state in ('available', 'limited')) as available_designer_count,
    (select count(*)::integer
       from public.design_orders o
       join public.design_team_members tm
         on tm.id = o.assigned_designer_id
        and tm.is_active = true
        and tm.is_public = true
      where o.show_in_public_activity = true
        and o.start_date is not null
        and o.target_completion_date is not null
        and o.status not in ('completed', 'cancelled', 'on_hold')) as active_public_project_count,
    (
      select min(c.work_date)
        from public.design_calendar_capacity c
       where c.work_date >= current_date
         and c.work_date <= current_date + coalesce(
           (select ss.public_calendar_days
              from public.design_service_settings ss
             where ss.id = true), 60
         )
         and c.total_slots > (
           select count(*)::integer
             from public.design_orders o
            where o.start_date <= c.work_date
              and o.target_completion_date >= c.work_date
              and o.status not in ('completed', 'cancelled')
         )
    ) as next_available_date;
$$;

-- Explicitly approved public activity. No customer name, WhatsApp, email,
-- project code, brief, invoice, file path, or internal admin note is returned.
create or replace function public.get_design_public_activity(p_limit integer default 6)
returns table (
  service_name text,
  designer_name text,
  estimated_days integer,
  start_date date,
  target_completion_date date,
  status_label text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    o.service_name_snapshot::text,
    tm.display_name::text,
    greatest(o.estimated_days_snapshot, 0)::integer,
    o.start_date,
    o.target_completion_date,
    case o.status
      when 'waiting_dp_payment' then 'Terjadwal'
      when 'scheduled' then 'Terjadwal'
      when 'in_progress' then 'Dalam proses'
      when 'waiting_customer_review' then 'Menunggu pemeriksaan'
      when 'revision' then 'Revisi'
      when 'waiting_final_payment' then 'Tahap akhir'
      when 'waiting_final_delivery' then 'Tahap akhir'
      when 'completed' then 'Selesai'
      else 'Dalam proses'
    end::text
  from public.design_orders o
  join public.design_team_members tm
    on tm.id = o.assigned_designer_id
   and tm.is_active = true
   and tm.is_public = true
  where o.show_in_public_activity = true
    and o.start_date is not null
    and o.target_completion_date is not null
    and o.status in (
      'waiting_dp_payment', 'scheduled', 'in_progress',
      'waiting_customer_review', 'revision',
      'waiting_final_payment', 'waiting_final_delivery', 'completed'
    )
    and (
      o.status <> 'completed'
      or o.completed_at >= now() - interval '30 days'
    )
  order by
    case when o.status = 'completed' then 1 else 0 end,
    o.target_completion_date asc nulls last,
    o.start_date asc nulls last
  limit greatest(1, least(coalesce(p_limit, 6), 12));
$$;

revoke all on function public.get_design_public_summary() from public;
revoke all on function public.get_design_public_activity(integer) from public;
grant execute on function public.get_design_public_summary() to anon, authenticated;
grant execute on function public.get_design_public_activity(integer) to anon, authenticated;

commit;
