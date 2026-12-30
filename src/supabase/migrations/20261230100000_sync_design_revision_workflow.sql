-- KIKI KREATOR: atomic revision billing + workflow. Apply AFTER existing migrations.
-- No Kelas Desain tables/functions are changed. Keep a DB backup before applying.
begin;

alter table public.design_orders add column if not exists base_service_amount numeric;

-- Fail before any data change if the uploaded ZIP's missing legacy RPCs
-- are not present with the expected contract on this database.
do $$
begin
  if to_regprocedure('public.verify_design_invoice(uuid,text,text)') is null
    or to_regprocedure('public.admin_confirm_design_final_delivery(uuid)') is null then
    raise exception 'RPC lama verify_design_invoice(uuid,text,text) atau admin_confirm_design_final_delivery(uuid) tidak ditemukan. Periksa signature pada database sebelum melanjutkan.';
  end if;
end $$;

-- Never silently discard legacy duplicate invoices or active revision requests.
do $$
begin
  if exists (select 1 from public.design_invoices where invoice_type = 'revision' and status <> 'void'
    group by revision_request_id having count(*) > 1 or revision_request_id is null) then
    raise exception 'Ada invoice revisi aktif ganda/tanpa relasi. Audit invoice tersebut sebelum migration.';
  end if;
  if exists (select 1 from public.design_revision_requests
    where status in ('awaiting_payment_approval','submitted','reviewed','in_progress')
    group by project_id having count(*) > 1) then
    raise exception 'Ada proyek dengan lebih dari satu revisi aktif. Selesaikan konflik sebelum migration.';
  end if;
  if exists (select 1 from public.design_invoices i left join public.design_revision_requests r on r.id=i.revision_request_id
    where i.invoice_type='revision' and i.status<>'void' and (r.id is null or i.project_id<>r.project_id or i.amount<>r.additional_fee or r.status='rejected')) then
    raise exception 'Ada invoice revisi lama yang tidak cocok dengan revisinya. Audit data sebelum migration.';
  end if;
end $$;

create unique index if not exists design_one_active_revision_invoice_v2
  on public.design_invoices(revision_request_id)
  where invoice_type = 'revision' and status <> 'void';
create unique index if not exists design_one_active_revision_v2
  on public.design_revision_requests(project_id)
  where status in ('awaiting_payment_approval','submitted','reviewed','in_progress');
create unique index if not exists design_one_active_final_invoice_v2
  on public.design_invoices(project_id) where invoice_type='final' and status<>'void';

-- Recover the original base price only when there is supporting evidence.
-- Fixed: request snapshot. Full: original full invoice. DP custom: test the
-- current price and the two common legacy revision accounting variants.
do $$
declare
  p record; rev_total numeric; rev_paid numeric; initial_full numeric;
  snapshot_price numeric; candidates numeric[]; base numeric; initial_dp numeric;
begin
  for p in select * from public.design_orders where base_service_amount is null
    and exists(select 1 from public.design_invoices i where i.project_id=design_orders.id and i.invoice_type::text in ('revision','additional') and i.status<>'void')
  loop
    select coalesce(sum(amount),0), coalesce(sum(amount) filter(where status='paid'),0)
      into rev_total,rev_paid from public.design_invoices
      where project_id=p.id and invoice_type::text in ('revision','additional') and status<>'void';
    select max(amount) into initial_full from public.design_invoices
      where project_id=p.id and invoice_type='full' and status<>'void';
    select price_snapshot into snapshot_price from public.design_order_requests
      where id=p.request_id and pricing_mode='fixed';
    if initial_full is not null and snapshot_price is not null and initial_full<>snapshot_price then
      raise exception 'Harga paket dan invoice penuh proyek % tidak cocok. Audit dahulu.',p.project_code;
    end if;
    base := coalesce(initial_full,snapshot_price);
    if base is null then
      select max(amount) into initial_dp from public.design_invoices
        where project_id=p.id and invoice_type='dp' and status<>'void';
      select array_agg(distinct x) into candidates
      from unnest(array[p.total_amount::numeric, p.total_amount::numeric-rev_total, p.total_amount::numeric-rev_paid]) x
      where x>=0 and p.dp_percentage>0 and abs(round(x*p.dp_percentage/100)-initial_dp)<=1;
      if coalesce(cardinality(candidates),0)<>1 then
        raise exception 'Harga dasar proyek % tidak dapat dipastikan. Audit invoice dan harga kesepakatan dahulu.',p.project_code;
      end if;
      base := candidates[1];
    end if;
    if base is null or base<0 then raise exception 'Harga dasar proyek % tidak valid.',p.project_code; end if;
    update public.design_orders set base_service_amount=base where id=p.id;
  end loop;
end $$;

-- Private helpers. Call only while holding a row lock on the project.
create or replace function public.design_sync_billing_v2(p_project_id uuid)
returns void language plpgsql set search_path=public,pg_temp as $$
declare
  p public.design_orders%rowtype; extras numeric; paid numeric;
begin
  select * into strict p from public.design_orders where id=p_project_id for update;
  select coalesce(sum(amount) filter(where invoice_type::text in ('revision','additional') and status<>'void'),0),
    coalesce(sum(amount) filter(where status='paid'),0)
    into extras,paid from public.design_invoices where project_id=p_project_id;
  if p.base_service_amount is null and extras<>0 then
    raise exception 'Harga dasar belum disinkronkan. Hubungi admin.';
  end if;
  update public.design_orders set base_service_amount=coalesce(p.base_service_amount,p.total_amount),
    total_amount=coalesce(p.base_service_amount,p.total_amount)+extras,amount_paid=paid
    where id=p_project_id;
end $$;

-- Sync legacy revision projects, without rewriting any invoice or paid history.
do $$
declare p record;
begin
  for p in select id from public.design_orders where base_service_amount is not null loop
    perform public.design_sync_billing_v2(p.id);
  end loop;
end $$;

-- Recover the old partial-update case, without moving already-approved projects.
update public.design_orders p set status='revision',updated_at=now()
where p.status='waiting_customer_review' and exists (
  select 1 from public.design_revision_requests r where r.project_id=p.id
  and r.status in ('submitted','reviewed','in_progress')
);

create or replace function public.design_assert_review_clear_v2(p_project_id uuid)
returns void language plpgsql set search_path=public,pg_temp as $$
begin
  if exists(select 1 from public.design_revision_requests where project_id=p_project_id
    and status in ('awaiting_payment_approval','submitted','reviewed','in_progress')) then
    raise exception 'Masih ada revisi aktif. Selesaikan atau batalkan revisi dahulu.';
  end if;
  if exists(select 1 from public.design_invoices where project_id=p_project_id
    and invoice_type::text in ('revision','additional') and status not in ('paid','void')) then
    raise exception 'Masih ada tagihan tambahan yang belum lunas.';
  end if;
end $$;

create or replace function public.design_assert_work_access_v2(p_project_id uuid)
returns void language plpgsql set search_path=public,pg_temp as $$
begin
  if not exists(select 1 from public.design_invoices where project_id=p_project_id
    and invoice_type in ('dp','full') and status='paid') then
    raise exception 'Pembayaran awal belum terverifikasi.';
  end if;
  if exists(select 1 from public.design_invoices where project_id=p_project_id and invoice_type in ('dp','full') and status not in ('paid','void')) then
    raise exception 'Masih ada invoice awal belum terverifikasi.';
  end if;
  if exists(select 1 from public.design_revision_requests r where r.project_id=p_project_id
    and r.status in ('awaiting_payment_approval','submitted','reviewed','in_progress')
    and (r.status='awaiting_payment_approval' or (r.additional_fee>0 and not exists(
      select 1 from public.design_invoices i where i.revision_request_id=r.id and i.project_id=r.project_id
      and i.invoice_type='revision' and i.status='paid' and i.amount=r.additional_fee)))) then
    raise exception 'Revisi tambahan menunggu persetujuan biaya atau pembayaran terverifikasi.';
  end if;
  if exists(select 1 from public.design_invoices where project_id=p_project_id
    and invoice_type='revision' and status not in ('paid','void')) then
    raise exception 'Revisi tambahan belum lunas terverifikasi.';
  end if;
end $$;

create or replace function public.design_submit_revision_v2(p_project_id uuid,p_description text,p_links jsonb)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare p public.design_orders%rowtype; r public.design_revision_requests%rowtype; used_count integer; next_number integer; fee numeric;
begin
  select * into strict p from public.design_orders where id=p_project_id for update;
  if p.status<>'waiting_customer_review' then raise exception 'Pengajuan revisi belum dibuka. Tunggu preview terbaru.'; end if;
  perform public.design_assert_review_clear_v2(p.id);
  if char_length(trim(p_description))<8 or char_length(p_description)>3000 then raise exception 'Jelaskan perubahan minimal 8 karakter.'; end if;
  select count(*) filter(where status<>'rejected'),coalesce(max(revision_number),0)+1
    into used_count,next_number from public.design_revision_requests where project_id=p.id;
  fee := case when used_count>=p.free_revision_count then coalesce(p.additional_revision_fee,0) else 0 end;
  r := jsonb_populate_record(null::public.design_revision_requests,jsonb_build_object('attachment_paths',coalesce(p_links,'[]'::jsonb)));
  if fee>0 then
    insert into public.design_revision_requests(project_id,revision_number,description,attachment_paths,additional_fee,status)
      values(p.id,next_number,p_description,r.attachment_paths,fee,'awaiting_payment_approval') returning * into r;
  else
    insert into public.design_revision_requests(project_id,revision_number,description,attachment_paths,additional_fee,status)
      values(p.id,next_number,p_description,r.attachment_paths,0,'submitted') returning * into r;
    update public.design_orders set status='revision',updated_at=now() where id=p.id;
  end if;
  insert into public.design_project_events(project_id,event_type,title,description,visible_to_customer)
    values(p.id,'revision_requested','Pengajuan revisi ke-'||next_number,
    case when fee>0 then 'Kuota gratis habis. Biaya Rp'||fee||' menunggu persetujuan klien.' else 'Permintaan revisi diterima tim desain.' end,true);
  return jsonb_build_object('revisionId',r.id,'revisionNumber',next_number,'fee',fee);
end $$;

create or replace function public.design_approve_revision_fee_v2(p_project_id uuid,p_revision_id uuid)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare p public.design_orders%rowtype; r public.design_revision_requests%rowtype; i public.design_invoices%rowtype;
begin
  select * into strict p from public.design_orders where id=p_project_id for update;
  select * into r from public.design_revision_requests where id=p_revision_id and project_id=p.id for update;
  if not found or r.additional_fee<=0 then raise exception 'Revisi tidak valid.'; end if;
  select * into i from public.design_invoices where project_id=p.id and revision_request_id=r.id and invoice_type='revision' and status<>'void';
  if found and r.status in ('submitted','reviewed','in_progress','completed') then
    return jsonb_build_object('invoiceId',i.id,'invoiceNumber',i.invoice_number);
  end if;
  if p.status<>'waiting_customer_review' or r.status<>'awaiting_payment_approval' then raise exception 'Revisi tidak sedang menunggu persetujuan biaya.'; end if;
  if i.id is not null then raise exception 'Invoice revisi sudah ada tetapi status belum sesuai. Hubungi admin.'; end if;
  perform public.design_sync_billing_v2(p.id);
  insert into public.design_invoices(project_id,revision_request_id,invoice_type,description,amount,status,due_date)
    values(p.id,r.id,'revision','Biaya revisi tambahan ke-'||r.revision_number,r.additional_fee,'unpaid',(now() at time zone 'Asia/Jakarta')::date+3)
    returning * into i;
  update public.design_revision_requests set status='submitted' where id=r.id;
  update public.design_orders set status='revision',updated_at=now() where id=p.id;
  perform public.design_sync_billing_v2(p.id);
  insert into public.design_project_events(project_id,event_type,title,description,visible_to_customer)
    values(p.id,'revision_fee_approved','Biaya revisi disetujui konsumen','Invoice '||i.invoice_number||' diterbitkan.',true);
  return jsonb_build_object('invoiceId',i.id,'invoiceNumber',i.invoice_number);
end $$;

create or replace function public.design_cancel_revision_v2(p_project_id uuid,p_revision_id uuid)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare p public.design_orders%rowtype; r public.design_revision_requests%rowtype; i public.design_invoices%rowtype;
begin
  select * into strict p from public.design_orders where id=p_project_id for update;
  select * into r from public.design_revision_requests where id=p_revision_id and project_id=p.id for update;
  if not found or r.additional_fee<=0 then raise exception 'Revisi tidak valid.'; end if;
  if r.status='rejected' then return jsonb_build_object('success',true); end if;
  if p.status not in ('waiting_customer_review','revision') or r.status not in ('awaiting_payment_approval','submitted','reviewed') then
    raise exception 'Revisi sudah dikerjakan atau tidak dapat dibatalkan.';
  end if;
  select * into i from public.design_invoices where project_id=p.id and revision_request_id=r.id and invoice_type='revision' and status<>'void' for update;
  if found then
    if i.status not in ('unpaid','rejected') then raise exception 'Pembayaran sudah dikirim. Hubungi admin untuk pembatalan.'; end if;
    update public.design_invoices set status='void',updated_at=now() where id=i.id;
  elsif r.status<>'awaiting_payment_approval' then raise exception 'Invoice revisi tidak ditemukan. Hubungi admin.';
  end if;
  update public.design_revision_requests set status='rejected' where id=r.id;
  update public.design_orders set status='waiting_customer_review',updated_at=now() where id=p.id;
  perform public.design_sync_billing_v2(p.id);
  insert into public.design_project_events(project_id,event_type,title,description,visible_to_customer)
    values(p.id,'revision_requested','Revisi ke-'||r.revision_number||' dibatalkan','Klien membatalkan revisi tambahan. Invoice yang belum dibayar dibatalkan.',true);
  return jsonb_build_object('success',true);
end $$;

-- Both customer approval and admin's existing final-invoice recovery use
-- the SAME project lock and accounting formula.
create or replace function public.design_issue_final_v2(p_project_id uuid,p_approve_preview boolean)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare p public.design_orders%rowtype; i public.design_invoices%rowtype; remaining numeric;
begin
  select * into strict p from public.design_orders where id=p_project_id for update;
  perform public.design_assert_review_clear_v2(p.id);
  if p.status in ('waiting_final_delivery','completed') and p_approve_preview then
    return jsonb_build_object('success',true,'message','Desain sudah disetujui.');
  end if;
  if p.status<>'waiting_final_payment' and (not p_approve_preview or p.status<>'waiting_customer_review') then
    raise exception 'Proyek belum berada pada tahap persetujuan/pelunasan.';
  end if;
  perform public.design_assert_work_access_v2(p.id);
  if not exists(select 1 from public.design_project_files where project_id=p.id and file_category='preview' and visible_to_customer) then
    raise exception 'Preview belum tersedia.';
  end if;
  perform public.design_sync_billing_v2(p.id);
  select * into p from public.design_orders where id=p.id;
  if p.amount_paid>p.total_amount then raise exception 'Pembayaran melebihi total proyek. Admin perlu melakukan rekonsiliasi.'; end if;
  remaining := greatest(p.total_amount-p.amount_paid,0);
  select * into i from public.design_invoices where project_id=p.id and invoice_type='final' and status<>'void' for update;
  if i.id is not null then
    if (i.status='paid' and remaining<>0) or (i.status<>'paid' and i.amount<>remaining) then
      raise exception 'Nominal invoice pelunasan lama tidak cocok dengan saldo. Hubungi admin.';
    end if;
  elsif remaining>0 then
    if p.payment_plan<>'dp' then raise exception 'Pembayaran penuh belum terverifikasi.'; end if;
    insert into public.design_invoices(project_id,invoice_type,description,amount,status,due_date)
      values(p.id,'final','Pelunasan proyek '||p.project_code,remaining,'unpaid',(now() at time zone 'Asia/Jakarta')::date+3)
      returning * into i;
    insert into public.design_project_events(project_id,event_type,title,description,visible_to_customer)
      values(p.id,'final_invoice_issued','Invoice pelunasan diterbitkan','Invoice '||i.invoice_number||' sebesar Rp'||remaining,true);
  end if;
  if remaining>0 then
    update public.design_orders set status='waiting_final_payment',progress_percent=100,updated_at=now() where id=p.id;
  else
    if exists(select 1 from public.design_invoices where project_id=p.id and status not in ('paid','void')) then
      raise exception 'Masih ada invoice aktif yang belum terverifikasi.';
    end if;
    update public.design_orders set status='waiting_final_delivery',progress_percent=100,updated_at=now() where id=p.id;
  end if;
  if p.status='waiting_customer_review' then
    insert into public.design_project_events(project_id,event_type,title,description,visible_to_customer)
      values(p.id,'design_approved','Desain disetujui konsumen',case when remaining>0 then 'Silakan lunasi invoice pelunasan.' else 'Pembayaran lunas. Admin menyiapkan pengiriman final.' end,true);
  end if;
  return jsonb_build_object('success',true,'message',case when remaining>0 then 'Invoice pelunasan '||i.invoice_number||' tersedia di menu Pembayaran.' else 'Desain disetujui dan pembayaran lunas.' end);
end $$;

-- Preview metadata, project state and revision completion must commit together.
create or replace function public.design_publish_preview_v2(p_project_id uuid,p_team_id uuid,p_user_id uuid,
  p_expected_updated_at timestamptz,p_file_name text,p_storage_path text,p_mime_type text,p_file_size bigint)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare p public.design_orders%rowtype;
begin
  select * into strict p from public.design_orders where id=p_project_id and assigned_designer_id=p_team_id for update;
  if p.status not in ('in_progress','revision') or p.updated_at is distinct from p_expected_updated_at then
    raise exception 'Status proyek berubah. Muat ulang sebelum mengunggah preview.';
  end if;
  perform public.design_assert_work_access_v2(p.id);
  insert into public.design_project_files(project_id,file_category,file_name,storage_path,mime_type,file_size,visible_to_customer,uploaded_by)
    values(p.id,'preview',p_file_name,p_storage_path,p_mime_type,p_file_size,true,p_user_id);
  update public.design_revision_requests set status='completed',completed_at=now()
    where project_id=p.id and status in ('submitted','reviewed','in_progress');
  update public.design_orders set status='waiting_customer_review',progress_percent=85,updated_at=now() where id=p.id;
  insert into public.design_project_events(project_id,event_type,title,description,visible_to_customer,created_by)
    values(p.id,'preview_uploaded','Preview desain tersedia','Tim desain mengunggah preview terbaru. Silakan periksa.',true,p_user_id);
  return jsonb_build_object('success',true);
end $$;

create or replace function public.design_update_progress_v2(p_project_id uuid,p_team_id uuid,p_user_id uuid,p_progress integer,p_status text)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare p public.design_orders%rowtype; target public.design_orders%rowtype;
begin
  select * into strict p from public.design_orders where id=p_project_id and assigned_designer_id=p_team_id for update;
  if p.status not in ('scheduled','in_progress','revision','on_hold') or p_status not in ('scheduled','in_progress','revision','on_hold') or p_progress not between 0 and 100 then
    raise exception 'Status atau progres tidak valid.';
  end if;
  perform public.design_assert_work_access_v2(p.id);
  if exists(select 1 from public.design_revision_requests where project_id=p.id and status in ('submitted','reviewed','in_progress')) then
    if p_status<>'on_hold' then p_status:='revision'; end if;
    update public.design_revision_requests set status='in_progress' where project_id=p.id and status in ('submitted','reviewed');
  elsif p_status='revision' then raise exception 'Tidak ada revisi aktif.';
  end if;
  target:=jsonb_populate_record(null::public.design_orders,jsonb_build_object('status',p_status));
  update public.design_orders set status=target.status,progress_percent=p_progress,updated_at=now() where id=p.id;
  insert into public.design_project_events(project_id,event_type,title,description,visible_to_customer,created_by)
    values(p.id,'progress_updated','Progres proyek diperbarui','Progres '||p_progress||'%.',true,p_user_id);
  return jsonb_build_object('success',true);
end $$;

-- Preserve legacy verified-payment/earning logic and its auth.uid() identity.
-- The wrapper is admin-only and re-syncs aggregates in the same transaction.
create or replace function public.design_verify_invoice_v2(p_invoice_id uuid,p_decision text,p_note text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare p public.design_orders%rowtype; i public.design_invoices%rowtype; project_key uuid;
begin
  if not exists(select 1 from public.jasa_design_staff where user_id=auth.uid() and role='admin' and is_active) then
    raise exception 'Akses admin diperlukan.';
  end if;
  if p_decision not in ('approve','reject') then raise exception 'Keputusan tidak valid.'; end if;
  select project_id into strict project_key from public.design_invoices where id=p_invoice_id;
  select * into strict p from public.design_orders where id=project_key for update;
  select * into strict i from public.design_invoices where id=p_invoice_id and project_id=p.id for update;
  if (i.status='paid' and p_decision='approve') or (i.status='rejected' and p_decision='reject') then
    return jsonb_build_object('success',true,'already_verified',true);
  end if;
  if i.status<>'proof_submitted' then raise exception 'Invoice tidak sedang menunggu verifikasi.'; end if;
  perform public.design_sync_billing_v2(p.id);
  if i.invoice_type='revision' then
    if p.status<>'revision' or not exists(select 1 from public.design_revision_requests where id=i.revision_request_id
      and project_id=p.id and status in ('submitted','reviewed','in_progress') and additional_fee=i.amount) then
      raise exception 'Status revisi tidak sesuai. Hubungi admin.';
    end if;
  elsif i.invoice_type='final' and p_decision='approve' then
    perform public.design_assert_review_clear_v2(p.id);
    if p.status<>'waiting_final_payment' or exists(select 1 from public.design_invoices where project_id=p.id and id<>i.id and status not in ('paid','void')) then
      raise exception 'Pelunasan belum dapat diverifikasi karena masih ada proses/tagihan lain.';
    end if;
    select * into p from public.design_orders where id=p.id;
    if i.amount<>greatest(p.total_amount-p.amount_paid,0) then raise exception 'Nominal pelunasan tidak sesuai saldo.'; end if;
  end if;
  perform public.verify_design_invoice(p_invoice_id,p_decision,p_note);
  if not exists(select 1 from public.design_invoices where id=i.id and
    ((p_decision='approve' and status='paid') or (p_decision='reject' and status='rejected'))) then
    raise exception 'Fungsi verifikasi lama belum mengubah status invoice sebagaimana mestinya.';
  end if;
  perform public.design_sync_billing_v2(p.id);
  if i.invoice_type='final' and p_decision='approve' then
    select * into p from public.design_orders where id=p.id;
    if p.amount_paid<>p.total_amount then raise exception 'Pelunasan belum cocok dengan total proyek.'; end if;
    update public.design_orders set status='waiting_final_delivery',progress_percent=100,updated_at=now() where id=p.id;
  end if;
  if i.invoice_type='revision' then
    update public.design_orders set status='revision',updated_at=now() where id=p.id;
    -- Do not let a legacy invoice handler accidentally complete the revision.
    update public.design_revision_requests set status='submitted',completed_at=null where id=i.revision_request_id;
  end if;
  return jsonb_build_object('success',true);
end $$;

create or replace function public.design_confirm_final_delivery_v2(p_project_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare p public.design_orders%rowtype; result jsonb;
begin
  if not exists(select 1 from public.jasa_design_staff where user_id=auth.uid() and role='admin' and is_active) then
    raise exception 'Akses admin diperlukan.';
  end if;
  select * into strict p from public.design_orders where id=p_project_id for update;
  if p.status='completed' then return jsonb_build_object('already_completed',true); end if;
  perform public.design_assert_review_clear_v2(p.id);
  perform public.design_sync_billing_v2(p.id);
  select * into p from public.design_orders where id=p.id;
  if p.status<>'waiting_final_delivery' or p.amount_paid<>p.total_amount or exists(
    select 1 from public.design_invoices where project_id=p.id and status not in ('paid','void')) then
    raise exception 'Seluruh invoice wajib lunas dan desain disetujui sebelum file final dikonfirmasi.';
  end if;
  select to_jsonb(public.admin_confirm_design_final_delivery(p.id)) into result;
  if not exists(select 1 from public.design_orders where id=p.id and status='completed') then
    raise exception 'Konfirmasi pengiriman belum mengubah status proyek.';
  end if;
  return coalesce(result,'{}'::jsonb);
end $$;

-- Restrict all new RPCs. Helpers/workflow are server-only; admin wrappers
-- have an explicit staff check, preserving the authenticated admin identity.
revoke all on function public.design_sync_billing_v2(uuid),public.design_assert_review_clear_v2(uuid),public.design_assert_work_access_v2(uuid),
 public.design_submit_revision_v2(uuid,text,jsonb),public.design_approve_revision_fee_v2(uuid,uuid),public.design_cancel_revision_v2(uuid,uuid),
 public.design_issue_final_v2(uuid,boolean),public.design_publish_preview_v2(uuid,uuid,uuid,timestamptz,text,text,text,bigint),
 public.design_update_progress_v2(uuid,uuid,uuid,integer,text),public.design_verify_invoice_v2(uuid,text,text),public.design_confirm_final_delivery_v2(uuid)
 from public,anon,authenticated;
grant execute on function public.design_sync_billing_v2(uuid),public.design_assert_review_clear_v2(uuid),public.design_assert_work_access_v2(uuid),
 public.design_submit_revision_v2(uuid,text,jsonb),public.design_approve_revision_fee_v2(uuid,uuid),public.design_cancel_revision_v2(uuid,uuid),
 public.design_issue_final_v2(uuid,boolean),public.design_publish_preview_v2(uuid,uuid,uuid,timestamptz,text,text,text,bigint),
 public.design_update_progress_v2(uuid,uuid,uuid,integer,text) to service_role;
-- Explicit grants needed for older restricted service_role deployments.
grant select,insert on public.design_invoices to service_role;
grant update(status,updated_at) on public.design_invoices to service_role;
grant select on public.design_orders to service_role;
grant update(base_service_amount,total_amount,amount_paid,status,progress_percent,updated_at) on public.design_orders to service_role;
grant select,insert on public.design_revision_requests to service_role;
grant update(status,completed_at) on public.design_revision_requests to service_role;
grant select,insert on public.design_project_files to service_role;
grant insert on public.design_project_events to service_role;
grant execute on function public.design_verify_invoice_v2(uuid,text,text),public.design_confirm_final_delivery_v2(uuid) to authenticated;

commit;
notify pgrst,'reload schema';
