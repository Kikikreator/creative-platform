-- ============================================================
-- KIKI KREATOR - JASA DESAIN: FINANCIAL SPLIT, WITHDRAWALS,
-- TEAM INVITATIONS, AND OPERATING DAYS
-- Additive only. Does not alter Kelas Desain financial records.
-- ============================================================

begin;

alter table public.design_orders
  add column if not exists completed_at timestamptz;

update public.design_orders
set completed_at = coalesce(completed_at, updated_at)
where status = 'completed' and completed_at is null;

alter table public.design_service_settings
  add column if not exists platform_share_percentage numeric(5,2) not null default 30,
  add column if not exists designer_share_percentage numeric(5,2) not null default 70,
  add column if not exists work_weekdays smallint[] not null default array[1,2,3,4,5]::smallint[],
  add column if not exists accepting_orders boolean not null default true;

alter table public.design_service_settings
  drop constraint if exists design_service_settings_share_total_check;
alter table public.design_service_settings
  add constraint design_service_settings_share_total_check
  check (
    platform_share_percentage >= 0
    and designer_share_percentage >= 0
    and platform_share_percentage + designer_share_percentage = 100
  );

alter table public.design_service_settings
  drop constraint if exists design_service_settings_work_weekdays_check;
alter table public.design_service_settings
  add constraint design_service_settings_work_weekdays_check
  check (
    cardinality(work_weekdays) between 1 and 7
    and work_weekdays <@ array[1,2,3,4,5,6,7]::smallint[]
  );

alter table public.design_team_members
  add column if not exists email text,
  add column if not exists invitation_status text not null default 'not_invited',
  add column if not exists invited_at timestamptz,
  add column if not exists accepted_at timestamptz;

alter table public.design_team_members
  drop constraint if exists design_team_members_invitation_status_check;
alter table public.design_team_members
  add constraint design_team_members_invitation_status_check
  check (invitation_status in ('not_invited','invited','accepted','failed'));

create unique index if not exists design_team_members_email_unique_idx
  on public.design_team_members (lower(email))
  where email is not null and length(trim(email)) > 0;

update public.design_team_members tm
set invitation_status = 'accepted',
    accepted_at = coalesce(tm.accepted_at, now())
where tm.auth_user_id is not null
  and exists (
    select 1 from public.jasa_design_staff staff
    where staff.user_id = tm.auth_user_id
      and staff.role = 'designer'
      and staff.is_active = true
  );

create table if not exists public.design_designer_earnings (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null unique references public.design_invoices(id) on delete restrict,
  project_id uuid not null references public.design_orders(id) on delete restrict,
  designer_id uuid not null references public.design_team_members(id) on delete restrict,
  amount_received bigint not null check (amount_received >= 0),
  platform_share_percentage numeric(5,2) not null check (platform_share_percentage >= 0 and platform_share_percentage <= 100),
  designer_share_percentage numeric(5,2) not null check (designer_share_percentage >= 0 and designer_share_percentage <= 100),
  platform_amount bigint not null check (platform_amount >= 0),
  designer_amount bigint not null check (designer_amount >= 0),
  status text not null default 'held' check (status in ('held','available')),
  created_at timestamptz not null default now(),
  available_at timestamptz,
  constraint design_designer_earnings_split_check
    check (platform_share_percentage + designer_share_percentage = 100),
  constraint design_designer_earnings_amount_check
    check (platform_amount + designer_amount = amount_received)
);

create index if not exists design_designer_earnings_designer_date_idx
  on public.design_designer_earnings (designer_id, created_at desc);
create index if not exists design_designer_earnings_project_idx
  on public.design_designer_earnings (project_id, status);

-- Backfill paid invoices that predate the earnings ledger.
insert into public.design_designer_earnings (
  invoice_id,project_id,designer_id,amount_received,
  platform_share_percentage,designer_share_percentage,
  platform_amount,designer_amount,status,created_at,available_at
)
select
  i.id,
  i.project_id,
  o.assigned_designer_id,
  i.amount,
  coalesce(s.platform_share_percentage,30),
  coalesce(s.designer_share_percentage,70),
  round(i.amount * coalesce(s.platform_share_percentage,30) / 100)::bigint,
  i.amount - round(i.amount * coalesce(s.platform_share_percentage,30) / 100)::bigint,
  case when o.status = 'completed' then 'available' else 'held' end,
  coalesce(i.verified_at,i.created_at),
  case when o.status = 'completed' then coalesce(i.verified_at,i.created_at) else null end
from public.design_invoices i
join public.design_orders o on o.id = i.project_id
left join public.design_service_settings s on s.id = true
where i.status = 'paid'
  and o.assigned_designer_id is not null
on conflict (invoice_id) do nothing;

create table if not exists public.design_designer_withdrawals (
  id uuid primary key default gen_random_uuid(),
  designer_id uuid not null references public.design_team_members(id) on delete restrict,
  amount bigint not null check (amount >= 10000),
  bank_name text not null,
  account_name text not null,
  account_number text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','paid')),
  admin_note text not null default '',
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  paid_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  constraint design_designer_withdrawals_bank_name_check check (length(trim(bank_name)) >= 2),
  constraint design_designer_withdrawals_account_name_check check (length(trim(account_name)) >= 3),
  constraint design_designer_withdrawals_account_number_check check (length(regexp_replace(account_number, '[^0-9]', '', 'g')) between 6 and 30)
);

create index if not exists design_designer_withdrawals_designer_date_idx
  on public.design_designer_withdrawals (designer_id, requested_at desc);
create index if not exists design_designer_withdrawals_status_date_idx
  on public.design_designer_withdrawals (status, requested_at desc);

alter table public.design_designer_earnings enable row level security;
alter table public.design_designer_withdrawals enable row level security;

drop policy if exists design_earnings_admin_all on public.design_designer_earnings;
create policy design_earnings_admin_all
on public.design_designer_earnings for all to authenticated
using (public.is_jasa_design_admin())
with check (public.is_jasa_design_admin());

drop policy if exists design_earnings_designer_read on public.design_designer_earnings;
create policy design_earnings_designer_read
on public.design_designer_earnings for select to authenticated
using (
  public.is_jasa_design_designer()
  and exists (
    select 1 from public.design_team_members tm
    where tm.id = designer_id and tm.auth_user_id = auth.uid() and tm.is_active = true
  )
);

drop policy if exists design_withdrawals_admin_all on public.design_designer_withdrawals;
create policy design_withdrawals_admin_all
on public.design_designer_withdrawals for all to authenticated
using (public.is_jasa_design_admin())
with check (public.is_jasa_design_admin());

drop policy if exists design_withdrawals_designer_read on public.design_designer_withdrawals;
create policy design_withdrawals_designer_read
on public.design_designer_withdrawals for select to authenticated
using (
  public.is_jasa_design_designer()
  and exists (
    select 1 from public.design_team_members tm
    where tm.id = designer_id and tm.auth_user_id = auth.uid() and tm.is_active = true
  )
);

revoke all on public.design_designer_earnings from public, anon;
revoke all on public.design_designer_withdrawals from public, anon;
grant select on public.design_designer_earnings to authenticated;
grant select on public.design_designer_withdrawals to authenticated;
grant all on public.design_designer_earnings to service_role;
grant all on public.design_designer_withdrawals to service_role;

-- A payment verification and its designer revenue allocation are atomic.
create or replace function public.verify_design_invoice(
  p_invoice_id uuid,
  p_decision text,
  p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_invoice public.design_invoices%rowtype;
  v_project public.design_orders%rowtype;
  v_paid_total bigint;
  v_platform_percentage numeric(5,2);
  v_designer_percentage numeric(5,2);
  v_platform_amount bigint;
  v_designer_amount bigint;
  v_next_status text;
begin
  if not public.is_jasa_design_admin() then
    raise exception 'Akses admin Jasa Desain diperlukan.' using errcode = '42501';
  end if;
  if p_decision not in ('approve','reject') then
    raise exception 'Keputusan verifikasi tidak valid.';
  end if;

  select * into v_invoice
  from public.design_invoices
  where id = p_invoice_id
  for update;

  if not found or v_invoice.status <> 'proof_submitted' then
    raise exception 'Invoice tidak ditemukan atau tidak sedang menunggu verifikasi.';
  end if;

  if p_decision = 'reject' then
    update public.design_invoices
      set status = 'rejected',
          verified_by = auth.uid(),
          verified_at = now(),
          updated_at = now(),
          payment_reference = nullif(left(trim(coalesce(p_note,'')),300),'')
    where id = v_invoice.id;

    insert into public.design_project_events
      (project_id,event_type,title,description,visible_to_customer,created_by)
    values
      (v_invoice.project_id,'payment_rejected','Bukti pembayaran perlu diperbaiki',
       'Bukti pembayaran invoice ' || v_invoice.invoice_number || ' belum dapat diterima.'
       || case when length(trim(coalesce(p_note,''))) > 0 then ' Catatan: ' || left(trim(p_note),300) else '' end,
       true,auth.uid());

    return jsonb_build_object('success',true,'status','rejected');
  end if;

  update public.design_invoices
    set status = 'paid',
        verified_by = auth.uid(),
        verified_at = now(),
        updated_at = now(),
        payment_reference = nullif(left(trim(coalesce(p_note,'')),300),'')
  where id = v_invoice.id;

  select * into v_project
  from public.design_orders
  where id = v_invoice.project_id
  for update;

  if not found then
    raise exception 'Proyek untuk invoice ini tidak ditemukan.';
  end if;

  select coalesce(sum(amount),0)::bigint into v_paid_total
  from public.design_invoices
  where project_id = v_project.id
    and status = 'paid'
    and invoice_type in ('dp','final');

  v_next_status := null;
  if v_invoice.invoice_type = 'dp' then
    v_next_status := 'scheduled';
  elsif v_invoice.invoice_type = 'final' and v_paid_total >= v_project.total_amount then
    v_next_status := 'waiting_final_delivery';
  elsif v_invoice.invoice_type = 'revision' then
    v_next_status := 'revision';
  end if;

  update public.design_orders
    set amount_paid = v_paid_total,
        status = coalesce(v_next_status,status),
        updated_at = now()
  where id = v_project.id;

  if v_invoice.invoice_type = 'revision' and v_invoice.revision_request_id is not null then
    update public.design_revision_requests
      set status = 'in_progress'
    where id = v_invoice.revision_request_id;
  end if;

  -- Keep one split for the entire project after its first verified payment.
  select platform_share_percentage, designer_share_percentage
    into v_platform_percentage, v_designer_percentage
  from public.design_designer_earnings
  where project_id = v_project.id
  order by created_at asc
  limit 1;

  if not found then
    select platform_share_percentage, designer_share_percentage
      into v_platform_percentage, v_designer_percentage
    from public.design_service_settings
    where id = true;
  end if;

  v_platform_percentage := coalesce(v_platform_percentage,30);
  v_designer_percentage := coalesce(v_designer_percentage,70);

  if v_project.assigned_designer_id is not null then
    v_platform_amount := round(v_invoice.amount * v_platform_percentage / 100)::bigint;
    v_designer_amount := v_invoice.amount - v_platform_amount;

    insert into public.design_designer_earnings (
      invoice_id,project_id,designer_id,amount_received,
      platform_share_percentage,designer_share_percentage,
      platform_amount,designer_amount,status
    )
    values (
      v_invoice.id,v_project.id,v_project.assigned_designer_id,v_invoice.amount,
      v_platform_percentage,v_designer_percentage,
      v_platform_amount,v_designer_amount,'held'
    )
    on conflict (invoice_id) do nothing;
  end if;

  insert into public.design_project_events
    (project_id,event_type,title,description,visible_to_customer,created_by)
  values
    (v_invoice.project_id,'payment_verified','Pembayaran diverifikasi',
     'Pembayaran invoice ' || v_invoice.invoice_number || ' telah diverifikasi.',
     true,auth.uid());

  return jsonb_build_object(
    'success',true,
    'status','paid',
    'amount_paid',v_paid_total,
    'project_status',coalesce(v_next_status,v_project.status)
  );
end;
$$;

revoke all on function public.verify_design_invoice(uuid,text,text) from public, anon;
grant execute on function public.verify_design_invoice(uuid,text,text) to authenticated;

-- Designer withdrawals are created only through this function so the
-- available balance cannot be bypassed from the browser.
create or replace function public.request_design_designer_withdrawal(
  p_amount bigint,
  p_bank_name text,
  p_account_name text,
  p_account_number text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_designer_id uuid;
  v_available bigint;
  v_reserved bigint;
  v_bank text := left(trim(coalesce(p_bank_name,'')),100);
  v_name text := left(trim(coalesce(p_account_name,'')),120);
  v_number text := regexp_replace(coalesce(p_account_number,''),'[^0-9]','','g');
  v_withdrawal public.design_designer_withdrawals%rowtype;
begin
  if not public.is_jasa_design_designer() then
    raise exception 'Akses desainer Jasa Desain diperlukan.' using errcode = '42501';
  end if;
  if p_amount is null or p_amount < 10000 then
    raise exception 'Penarikan minimum Rp10.000.';
  end if;
  if length(v_bank) < 2 or length(v_name) < 3 or length(v_number) not between 6 and 30 then
    raise exception 'Lengkapi nama bank, nama pemilik rekening, dan nomor rekening dengan benar.';
  end if;

  select id into v_designer_id
  from public.design_team_members
  where auth_user_id = auth.uid() and is_active = true
  for update;

  if v_designer_id is null then
    raise exception 'Profil desainer aktif tidak ditemukan.';
  end if;

  select coalesce(sum(designer_amount),0)::bigint into v_available
  from public.design_designer_earnings
  where designer_id = v_designer_id and status = 'available';

  select coalesce(sum(amount),0)::bigint into v_reserved
  from public.design_designer_withdrawals
  where designer_id = v_designer_id and status in ('pending','approved','paid');

  v_available := greatest(v_available - v_reserved,0);
  if p_amount > v_available then
    raise exception 'Saldo yang dapat ditarik tidak mencukupi. Saldo tersedia Rp%.', to_char(v_available,'FM999G999G999G990');
  end if;

  insert into public.design_designer_withdrawals
    (designer_id,amount,bank_name,account_name,account_number,status)
  values
    (v_designer_id,p_amount,v_bank,v_name,v_number,'pending')
  returning * into v_withdrawal;

  return jsonb_build_object('success',true,'withdrawal_id',v_withdrawal.id);
end;
$$;

revoke all on function public.request_design_designer_withdrawal(bigint,text,text,text) from public, anon;
grant execute on function public.request_design_designer_withdrawal(bigint,text,text,text) to authenticated;

create or replace function public.review_design_designer_withdrawal(
  p_withdrawal_id uuid,
  p_decision text,
  p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_withdrawal public.design_designer_withdrawals%rowtype;
  v_status text;
begin
  if not public.is_jasa_design_admin() then
    raise exception 'Akses admin Jasa Desain diperlukan.' using errcode = '42501';
  end if;

  select * into v_withdrawal
  from public.design_designer_withdrawals
  where id = p_withdrawal_id
  for update;

  if not found then raise exception 'Pengajuan penarikan tidak ditemukan.'; end if;

  if p_decision = 'approve' and v_withdrawal.status = 'pending' then
    v_status := 'approved';
  elsif p_decision = 'reject' and v_withdrawal.status = 'pending' then
    v_status := 'rejected';
  elsif p_decision = 'paid' and v_withdrawal.status = 'approved' then
    v_status := 'paid';
  else
    raise exception 'Status pengajuan tidak sesuai dengan tindakan.';
  end if;

  update public.design_designer_withdrawals
  set status = v_status,
      admin_note = left(trim(coalesce(p_note,'')),500),
      reviewed_at = case when v_status in ('approved','rejected') then now() else reviewed_at end,
      paid_at = case when v_status = 'paid' then now() else paid_at end,
      reviewed_by = auth.uid()
  where id = v_withdrawal.id;

  return jsonb_build_object('success',true,'status',v_status);
end;
$$;

revoke all on function public.review_design_designer_withdrawal(uuid,text,text) from public, anon;
grant execute on function public.review_design_designer_withdrawal(uuid,text,text) to authenticated;

create or replace function public.complete_design_project_after_final_upload(p_project_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_designer_id uuid;
  v_project public.design_orders%rowtype;
begin
  if not public.is_jasa_design_designer() then
    raise exception 'Akses desainer Jasa Desain diperlukan.' using errcode = '42501';
  end if;

  select id into v_designer_id
  from public.design_team_members
  where auth_user_id = auth.uid() and is_active = true;

  if v_designer_id is null then
    raise exception 'Profil desainer aktif tidak ditemukan.';
  end if;

  select * into v_project
  from public.design_orders
  where id = p_project_id
    and assigned_designer_id = v_designer_id
  for update;

  if not found then
    raise exception 'Proyek tidak ditemukan atau bukan penugasan desainer ini.';
  end if;
  if v_project.status <> 'waiting_final_delivery' then
    raise exception 'Proyek belum berada pada tahap penyerahan file final.';
  end if;
  if v_project.amount_paid < v_project.total_amount then
    raise exception 'Pelunasan proyek belum terpenuhi.';
  end if;
  if exists (
    select 1 from public.design_invoices
    where project_id = v_project.id
      and status in ('unpaid','proof_submitted','rejected')
  ) then
    raise exception 'Masih ada tagihan proyek yang belum lunas atau menunggu verifikasi.';
  end if;

  update public.design_orders
  set status = 'completed',
      progress_percent = 100,
      completed_at = now(),
      updated_at = now()
  where id = v_project.id;

  update public.design_designer_earnings
  set status = 'available',
      available_at = now()
  where project_id = v_project.id
    and status = 'held';

  insert into public.design_project_events
    (project_id,event_type,title,description,visible_to_customer,created_by)
  values
    (v_project.id,'final_delivered','File final telah diserahkan',
     'File final proyek tersedia untuk diunduh melalui Portal Proyek.',
     true,auth.uid());

  return jsonb_build_object('success',true,'status','completed');
end;
$$;

revoke all on function public.complete_design_project_after_final_upload(uuid) from public, anon;
grant execute on function public.complete_design_project_after_final_upload(uuid) to authenticated;

-- Respect configured weekdays. An explicit date-capacity record can open
-- a weekend or holiday; otherwise non-working days are shown as closed.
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
  with settings as (
    select public_calendar_days, work_weekdays, accepting_orders
    from public.design_service_settings
    where id = true
  ), today as (
    select (now() at time zone 'Asia/Jakarta')::date as local_today
  ), days as (
    select generate_series(
      date_trunc('month', p_month)::date,
      (date_trunc('month', p_month) + interval '1 month - 1 day')::date,
      interval '1 day'
    )::date as day
  ), capacity as (
    select d.day,
      case
        when d.day < t.local_today then null
        when d.day > t.local_today + coalesce((select public_calendar_days from settings),60) then null
        when not coalesce((select accepting_orders from settings),true) then 0
        when c.work_date is not null then c.total_slots::integer
        when extract(isodow from d.day)::smallint <> all(coalesce((select work_weekdays from settings),array[1,2,3,4,5]::smallint[])) then 0
        else null
      end as total,
      case
        when d.day >= t.local_today
          and d.day <= t.local_today + coalesce((select public_calendar_days from settings),60)
          and not coalesce((select accepting_orders from settings),true)
        then true
        when d.day >= t.local_today
          and d.day <= t.local_today + coalesce((select public_calendar_days from settings),60)
          and coalesce((select accepting_orders from settings),true)
          and c.work_date is null
          and extract(isodow from d.day)::smallint <> all(coalesce((select work_weekdays from settings),array[1,2,3,4,5]::smallint[]))
        then true else false
      end as is_closed
    from days d
    left join public.design_calendar_capacity c on c.work_date = d.day
    cross join today t
  ), booked as (
    select c.day, count(o.id)::integer as booked
    from capacity c
    left join public.design_orders o
      on o.start_date <= c.day
      and o.target_completion_date >= c.day
      and o.status not in ('completed','cancelled')
    group by c.day
  )
  select c.day,
    coalesce(c.total,0)::integer,
    b.booked,
    greatest(coalesce(c.total,0)-b.booked,0)::integer,
    case
      when c.total is null then 'not_set'
      when c.is_closed then 'closed'
      when greatest(c.total-b.booked,0)=0 then 'full'
      when greatest(c.total-b.booked,0)<=1 then 'limited'
      else 'available'
    end
  from capacity c
  join booked b on b.day = c.day
  order by c.day;
$$;

revoke all on function public.get_design_public_calendar(date) from public;
grant execute on function public.get_design_public_calendar(date) to anon, authenticated;

commit;
