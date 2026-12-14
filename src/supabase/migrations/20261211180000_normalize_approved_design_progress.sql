-- A preview that has been approved is a completed design stage.
-- The remaining work is payment/final handover, not design production.
update public.design_orders
set progress_percent = 100,
    updated_at = now()
where status in ('waiting_final_payment', 'waiting_final_delivery', 'completed')
  and coalesce(progress_percent, 0) < 100;
