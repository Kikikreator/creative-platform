-- READ ONLY, optional: after the new migration. Do not run the old v2 audit
-- to judge manual extra fees because its formula does not include them.
-- 1) Expected: zero rows (existing discrepancies require manual reconciliation).
with billing as (
  select project_id,
    coalesce(sum(amount) filter(where status='paid'),0) as paid,
    coalesce(sum(amount) filter(where invoice_type::text in ('revision','additional') and status<>'void'),0) as legacy_extra,
    count(*) filter(where status not in ('paid','void')) as open_invoices,
    count(*) filter(where invoice_type='final' and status<>'void') as finals
  from public.design_invoices group by project_id
)
select p.project_code,p.status,p.base_service_amount,p.total_amount,p.amount_paid,
  p.final_revision_fee,p.final_legacy_balance,coalesce(b.paid,0) as invoice_paid
from public.design_orders p left join billing b on b.project_id=p.id
where (p.base_service_amount is not null and
   (p.total_amount<>p.base_service_amount+coalesce(b.legacy_extra,0)+p.final_revision_fee+p.final_legacy_balance
    or p.amount_paid<>coalesce(b.paid,0)))
  or coalesce(b.finals,0)>1
  or (p.status in ('waiting_final_delivery','completed') and
      (p.amount_paid<>p.total_amount or coalesce(b.open_invoices,0)>0));

-- 2) Outstanding final invoices must equal the current balance.
select p.project_code,i.invoice_number,i.amount as final_invoice,p.total_amount-p.amount_paid as balance
from public.design_orders p join public.design_invoices i on i.project_id=p.id
where i.invoice_type='final' and i.status not in ('paid','void')
  and i.amount<>p.total_amount-p.amount_paid;

-- 3) Confirmed projects with a held fee or a missing fee record for a paid invoice.
select p.project_code,e.invoice_id,e.status,e.designer_amount
from public.design_orders p join public.design_designer_earnings e on e.project_id=p.id
where p.status='completed' and e.status='held';
select p.project_code,i.invoice_number
from public.design_orders p join public.design_invoices i on i.project_id=p.id
where p.final_acc_confirmed_at is not null and i.status='paid'
  and not exists(select 1 from public.design_designer_earnings e where e.invoice_id=i.id);
