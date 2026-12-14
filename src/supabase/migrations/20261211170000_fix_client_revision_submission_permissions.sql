-- KIKI KREATOR - FIX CLIENT REVISION REQUEST SUBMISSION
-- The customer portal creates revision requests through the server-only
-- service_role API. SELECT was granted by earlier designer workflow patches,
-- but INSERT was missing; PostgREST therefore returned a permission error
-- and the portal showed "Pengajuan revisi belum dapat disimpan."
-- This does not grant direct access to anon/authenticated users.

begin;

grant usage on schema public to service_role;

grant select, insert
  on table public.design_revision_requests
  to service_role;

-- The revision endpoint also updates the project state and publishes an event.
grant select
  on table public.design_orders
  to service_role;

grant update (status, updated_at)
  on table public.design_orders
  to service_role;

grant insert
  on table public.design_project_events
  to service_role;

commit;

notify pgrst, 'reload schema';

-- All checks below should return true.
select
  has_table_privilege('service_role', 'public.design_revision_requests', 'SELECT') as revisions_select,
  has_table_privilege('service_role', 'public.design_revision_requests', 'INSERT') as revisions_insert,
  has_table_privilege('service_role', 'public.design_orders', 'SELECT') as orders_select,
  has_column_privilege('service_role', 'public.design_orders', 'status', 'UPDATE') as orders_status_update,
  has_column_privilege('service_role', 'public.design_orders', 'updated_at', 'UPDATE') as orders_updated_at_update,
  has_table_privilege('service_role', 'public.design_project_events', 'INSERT') as events_insert;
