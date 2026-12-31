-- OPTIONAL INTEGRATION TEST — STAGING ONLY (not a migration).
-- Prepare 4 distinct dummy projects, each with a designer and only its
-- verified initial invoice (DP, DP, full, full). No real customer/payment.
-- Replace the five zero UUIDs below with the staging admin & project IDs.
-- The transaction always ends in ROLLBACK; do not use on production.
begin;
do $test$
declare
  admin_id uuid := '00000000-0000-0000-0000-000000000000';
  project_ids uuid[] := array[
    '00000000-0000-0000-0000-000000000000'::uuid,
    '00000000-0000-0000-0000-000000000000'::uuid,
    '00000000-0000-0000-0000-000000000000'::uuid,
    '00000000-0000-0000-0000-000000000000'::uuid
  ];
  fees numeric[] := array[0,25000,0,25000];
  x integer; p public.design_orders%rowtype; i public.design_invoices%rowtype;
  expected numeric; base numeric; expected_total numeric; expected_count integer; note text;
begin
  if admin_id='00000000-0000-0000-0000-000000000000' or
    '00000000-0000-0000-0000-000000000000'::uuid=any(project_ids) or
    (select count(distinct id) from unnest(project_ids) id)<>4 then
    raise exception 'Isi UUID admin staging dan empat proyek dummy yang berbeda terlebih dahulu.';
  end if;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated')::text,true);
  if public.is_jasa_design_admin() is distinct from true then raise exception 'Admin staging tidak valid.'; end if;
  for x in 1..4 loop
    select * into strict p from public.design_orders where id=project_ids[x] for update;
    if p.assigned_designer_id is null or p.status in ('completed','cancelled','waiting_final_payment','waiting_final_delivery')
        or p.final_acc_confirmed_at is not null
        or p.payment_plan::text<>case when x<=2 then 'dp' else 'full' end
        or (select count(*) from public.design_invoices where project_id=p.id and status<>'void')<>1
        or not exists(select 1 from public.design_invoices where project_id=p.id and invoice_type::text=p.payment_plan::text and status='paid') then
      raise exception 'Kasus % tidak memenuhi prasyarat dummy baru dengan satu invoice awal lunas.',x;
    end if;
    if not exists(select 1 from public.design_designer_earnings where project_id=p.id and status='held') then
      raise exception 'Kasus % belum mempunyai fee awal held.',x;
    end if;
    perform public.design_sync_billing_v2(p.id);
    select * into p from public.design_orders where id=p.id;
    base := p.total_amount; expected_total := base+fees[x]; expected := expected_total-p.amount_paid;
    expected_count := case when expected>0 then 1 else 0 end;
    note := case when fees[x]>0 then 'Tes staging biaya revisi' else null end;
    if (x<=2 and base<=p.amount_paid) or (x>2 and base<>p.amount_paid) then
      raise exception 'Saldo awal kasus % tidak sesuai skema.',x;
    end if;
    -- No preview or revision form needed. Test idempotent issuance and sync.
    perform public.design_issue_final_v3(p.id,fees[x],note);
    perform public.design_issue_final_v3(p.id,fees[x],note);
    perform public.design_sync_billing_v2(p.id);
    select * into p from public.design_orders where id=p.id;
    if p.total_amount<>expected_total or p.final_revision_fee<>fees[x] or p.progress_percent<>100 then
      raise exception 'Total/progres tidak konsisten pada kasus %.',x;
    end if;
    if (select count(*) from public.design_invoices where project_id=p.id and invoice_type='final' and status<>'void')<>expected_count then
      raise exception 'Jumlah invoice final salah pada kasus %.',x;
    end if;
    if expected_count=1 then
      select * into strict i from public.design_invoices where project_id=p.id and invoice_type='final' and status<>'void';
      if p.status<>'waiting_final_payment' or i.amount<>expected then raise exception 'Nominal/status salah pada kasus %.',x; end if;
      -- Simulate proof submission at DB level only; the real upload must be tested separately via UI.
      update public.design_invoices set status='proof_submitted',updated_at=now() where id=i.id;
      perform public.design_verify_invoice_v2(i.id,'approve','Tes rollback staging');
      if not exists(select 1 from public.design_designer_earnings where invoice_id=i.id) then
        raise exception 'Fee invoice final tidak tercatat pada kasus %.',x;
      end if;
    end if;
    select * into p from public.design_orders where id=p.id;
    if p.status<>'waiting_final_delivery' or p.amount_paid<>p.total_amount then
      raise exception 'Verifikasi tidak menghasilkan status siap kirim/lunas pada kasus %.',x;
    end if;
    perform public.design_confirm_final_delivery_v2(p.id);
    if not exists(select 1 from public.design_orders where id=p.id and status='completed') or
      exists(select 1 from public.design_designer_earnings where project_id=p.id and status='held') or
      not exists(select 1 from public.design_designer_earnings where project_id=p.id and status='available') then
      raise exception 'Penyelesaian atau pelepasan fee gagal pada kasus %.',x;
    end if;
    raise notice 'PASS kasus %: final=%, total=%, completed dan fee available',x,expected,expected_total;
  end loop;
end $test$;
rollback;
