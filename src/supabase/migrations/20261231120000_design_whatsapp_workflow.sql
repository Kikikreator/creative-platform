-- Workflow WhatsApp: after 20261230100000_sync_design_revision_workflow.sql.
-- Existing invoices, preview files, events, revisions and earnings remain stored.
begin;
do $$
begin
  if to_regprocedure('public.is_jasa_design_admin()') is null
    or to_regprocedure('public.verify_design_invoice(uuid,text,text)') is null
    or to_regprocedure('public.admin_confirm_design_final_delivery(uuid)') is null
    or to_regprocedure('public.design_sync_billing_v2(uuid)') is null then
      raise exception 'Migration workflow 20261230 atau RPC admin/fee lama belum terpasang.';
  end if;
end $$;
alter table public.design_orders
  add column if not exists final_revision_fee numeric not null default 0 check (final_revision_fee >= 0),
  add column if not exists final_revision_note text,
  add column if not exists final_legacy_balance numeric not null default 0 check (final_legacy_balance >= 0),
  add column if not exists final_acc_confirmed_at timestamptz;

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
    total_amount=coalesce(p.base_service_amount,p.total_amount)+extras+p.final_revision_fee+p.final_legacy_balance,amount_paid=paid
    where id=p_project_id;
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
end $$;

-- Admin confirmation is serialized on the project row. Existing final invoices
-- are immutable; retries cannot duplicate a bill or add the fee twice.
create or replace function public.design_issue_final_v3(
  p_project_id uuid, p_additional_revision_fee numeric default 0, p_revision_note text default null
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  p public.design_orders%rowtype; i public.design_invoices%rowtype;
  fee numeric := coalesce(p_additional_revision_fee,0);
  note text := nullif(btrim(coalesce(p_revision_note,'')),'');
  remaining numeric; rolled numeric;
begin
  if auth.role() is distinct from 'service_role' and (auth.uid() is null or public.is_jasa_design_admin() is distinct from true) then raise exception 'Akses admin diperlukan.'; end if;
  if fee<0 or fee>1000000000000 or fee<>trunc(fee) or char_length(coalesce(note,''))>2000 then
    raise exception 'Biaya revisi harus berupa rupiah bulat nonnegatif dan catatan maksimal 2000 karakter.';
  end if;
  select * into strict p from public.design_orders where id=p_project_id for update;
  if p.status in ('completed','cancelled') then raise exception 'Proyek sudah ditutup.'; end if;
  -- Serialize against proof upload, which uses a compare-and-set invoice update.
  perform id from public.design_invoices where project_id=p.id order by id for update;
  perform public.design_assert_work_access_v2(p.id);
  perform public.design_sync_billing_v2(p.id);
  select * into p from public.design_orders where id=p.id;
  if p.amount_paid>p.total_amount then raise exception 'Pembayaran melebihi total proyek. Rekonsiliasi diperlukan.'; end if;
  select * into i from public.design_invoices where project_id=p.id and invoice_type='final' and status<>'void' for update;
  if i.id is not null or p.final_acc_confirmed_at is not null then
    if fee<>p.final_revision_fee or note is distinct from p.final_revision_note then
      raise exception 'ACC/tagihan akhir sudah tercatat. Nominal dan catatan tidak dapat diubah.';
    end if;
    remaining:=p.total_amount-p.amount_paid;
    if (i.id is null and remaining<>0) or (i.id is not null and ((i.status='paid' and remaining<>0) or (i.status<>'paid' and i.amount<>remaining))) then
      raise exception 'Saldo invoice akhir tidak cocok. Rekonsiliasi diperlukan.';
    end if;
    if exists(select 1 from public.design_invoices where project_id=p.id and status not in ('paid','void') and (i.id is null or id<>i.id)) then
      raise exception 'Masih ada invoice lain yang harus direkonsiliasi.';
    end if;
  else
    -- A pending historical proof must be verified/rejected before merging bills.
    if exists(select 1 from public.design_invoices where project_id=p.id and status='proof_submitted') then
      raise exception 'Verifikasi atau tolak bukti transfer lama terlebih dahulu.';
    end if;
    if exists(select 1 from public.design_invoices where project_id=p.id and status not in ('paid','void') and invoice_type::text not in ('revision','additional')) then
      raise exception 'Masih ada invoice lain yang belum terverifikasi.';
    end if;
    select coalesce(sum(amount),0) into rolled from public.design_invoices
      where project_id=p.id and invoice_type::text in ('revision','additional') and status not in ('paid','void');
    -- Supersede outstanding historical extras by one final invoice, not deletion.
    update public.design_invoices set status='void',updated_at=now()
      where project_id=p.id and invoice_type::text in ('revision','additional') and status not in ('paid','void');
    update public.design_orders set final_revision_fee=fee,final_revision_note=note,
      final_legacy_balance=rolled,final_acc_confirmed_at=now() where id=p.id;
    perform public.design_sync_billing_v2(p.id);
    select * into p from public.design_orders where id=p.id;
    remaining:=p.total_amount-p.amount_paid;
    if remaining>0 then
      insert into public.design_invoices(project_id,invoice_type,description,amount,status,due_date)
        values(p.id,'final','Pelunasan proyek '||p.project_code||': sisa paket Rp '||greatest(remaining-fee-rolled,0)||
          case when fee>0 then ' + revisi tambahan Rp '||fee else '' end||
          case when rolled>0 then ' + tagihan lama Rp '||rolled else '' end,
          remaining,'unpaid',(now() at time zone 'Asia/Jakarta')::date+3) returning * into i;
      insert into public.design_project_events(project_id,event_type,title,description,visible_to_customer)
        values(p.id,'final_invoice_issued','Invoice pelunasan diterbitkan','Invoice '||i.invoice_number||' sebesar Rp '||remaining,true);
    end if;
    insert into public.design_project_events(project_id,event_type,title,description,visible_to_customer)
      values(p.id,'design_approved','ACC klien dikonfirmasi admin via WhatsApp',
        case when remaining>0 then 'Silakan lunasi invoice pelunasan.' else 'Pembayaran lunas. Admin akan mengirim file final via WhatsApp.' end,true);
  end if;
  if remaining>0 then
    update public.design_orders set status='waiting_final_payment',progress_percent=100,updated_at=now() where id=p.id;
  else
    update public.design_orders set status='waiting_final_delivery',progress_percent=100,updated_at=now() where id=p.id;
  end if;
  return jsonb_build_object('success',true,'message',case when remaining>0 then 'Invoice pelunasan '||i.invoice_number||' tersedia di portal.' else 'Pembayaran lunas. Siap kirim file final via WhatsApp.' end);
end $$;

-- Retain the previous trusted server recovery call for already-approved projects.
-- Never allow the retired client approval call.
create or replace function public.design_issue_final_v2(p_project_id uuid,p_approve_preview boolean)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
begin
  if p_approve_preview is distinct from false then raise exception 'Persetujuan desain dilakukan melalui WhatsApp.'; end if;
  if not exists(select 1 from public.design_orders where id=p_project_id and status='waiting_final_payment') then
    raise exception 'Gunakan konfirmasi ACC melalui panel admin.';
  end if;
  return public.design_issue_final_v3(p_project_id,0,null);
end $$;
create or replace function public.design_update_progress_v2(p_project_id uuid,p_team_id uuid,p_user_id uuid,p_progress integer,p_status text)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare p public.design_orders%rowtype; target public.design_orders%rowtype;
begin
  select * into strict p from public.design_orders where id=p_project_id and assigned_designer_id=p_team_id for update;
  if p.status not in ('scheduled','in_progress','revision','on_hold','waiting_customer_review') or p_status not in ('scheduled','in_progress','revision','on_hold') or p_progress is null or p_status is null or p_progress not between 0 and 100 then
    raise exception 'Status atau progres tidak valid.';
  end if;
  perform public.design_assert_work_access_v2(p.id);
  target:=jsonb_populate_record(null::public.design_orders,jsonb_build_object('status',p_status));
  update public.design_orders set status=target.status,progress_percent=p_progress,updated_at=now() where id=p.id;
  insert into public.design_project_events(project_id,event_type,title,description,visible_to_customer,created_by)
    values(p.id,'progress_updated','Progres proyek diperbarui','Progres '||p_progress||'%.',true,p_user_id);
  return jsonb_build_object('success',true);
end $$;
create or replace function public.design_verify_invoice_v2(p_invoice_id uuid,p_decision text,p_note text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare p public.design_orders%rowtype; i public.design_invoices%rowtype; project_key uuid;
begin
  if auth.uid() is null or public.is_jasa_design_admin() is distinct from true then
    raise exception 'Akses admin diperlukan.';
  end if;
  if p_decision is null or p_decision not in ('approve','reject') then raise exception 'Keputusan tidak valid.'; end if;
  select project_id into strict project_key from public.design_invoices where id=p_invoice_id;
  select * into strict p from public.design_orders where id=project_key for update;
  select * into strict i from public.design_invoices where id=p_invoice_id and project_id=p.id for update;
  if (i.status='paid' and p_decision='approve') or (i.status='rejected' and p_decision='reject') then
    return jsonb_build_object('success',true,'already_verified',true);
  end if;
  if i.status<>'proof_submitted' then raise exception 'Invoice tidak sedang menunggu verifikasi.'; end if;
  perform public.design_sync_billing_v2(p.id);
  if i.invoice_type='final' and p_decision='approve' then
    perform public.design_assert_work_access_v2(p.id);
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
    if p.assigned_designer_id is not null and not exists(select 1 from public.design_designer_earnings where invoice_id=i.id and project_id=p.id) then
      raise exception 'Fee pelunasan belum tercatat. Verifikasi dibatalkan agar pencatatan keuangan tetap konsisten.';
    end if;
    update public.design_orders set status='waiting_final_delivery',progress_percent=100,updated_at=now() where id=p.id;
  end if;
  if i.invoice_type::text in ('revision','additional') then
    -- Historical proofs can still be verified without changing the WA workflow.
    update public.design_orders set status=p.status,progress_percent=p.progress_percent,updated_at=now() where id=p.id;
  end if;
  return jsonb_build_object('success',true);
end $$;
create or replace function public.design_confirm_final_delivery_v2(p_project_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare p public.design_orders%rowtype; result jsonb;
begin
  if auth.uid() is null or public.is_jasa_design_admin() is distinct from true then
    raise exception 'Akses admin diperlukan.';
  end if;
  select * into strict p from public.design_orders where id=p_project_id for update;
  if p.status='completed' then return jsonb_build_object('already_completed',true); end if;
  perform public.design_assert_work_access_v2(p.id);
  perform public.design_sync_billing_v2(p.id);
  select * into p from public.design_orders where id=p.id;
  if p.status<>'waiting_final_delivery' or p.amount_paid<>p.total_amount or exists(
    select 1 from public.design_invoices where project_id=p.id and status not in ('paid','void')) then
    raise exception 'Seluruh invoice wajib lunas dan desain disetujui sebelum pengiriman final via WhatsApp dikonfirmasi.';
  end if;
  select to_jsonb(public.admin_confirm_design_final_delivery(p.id)) into result;
  if not exists(select 1 from public.design_orders where id=p.id and status='completed') then
    raise exception 'Konfirmasi pengiriman belum mengubah status proyek.';
  end if;
  if exists(select 1 from public.design_designer_earnings where project_id=p.id and status='held') then
    raise exception 'Masih ada fee desainer ditahan. Konfirmasi penyelesaian dibatalkan.';
  end if;
  return coalesce(result,'{}'::jsonb);
end $$;

revoke all on function public.design_issue_final_v3(uuid,numeric,text) from public,anon,authenticated,service_role;
grant execute on function public.design_issue_final_v3(uuid,numeric,text) to authenticated,service_role;
revoke all on function public.design_issue_final_v2(uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.design_issue_final_v2(uuid,boolean) to authenticated,service_role;
-- Disable the old web-based preview and revision entry points (historical data stays).
revoke execute on function public.design_submit_revision_v2(uuid,text,jsonb),
  public.design_approve_revision_fee_v2(uuid,uuid),public.design_cancel_revision_v2(uuid,uuid),
  public.design_publish_preview_v2(uuid,uuid,uuid,timestamptz,text,text,text,bigint)
  from public,anon,authenticated,service_role;
commit;
notify pgrst,'reload schema';
