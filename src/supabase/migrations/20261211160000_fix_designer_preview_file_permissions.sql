-- KIKI KREATOR - FIX DESIGNER PREVIEW / FINAL FILE METADATA PERMISSIONS
-- The designer upload route uses the server-only service_role client for
-- project validation, private storage metadata, status updates and events.
-- This migration grants only the operations required by that server route.
-- No access is granted to anon or ordinary authenticated users.

begin;

grant usage on schema public to service_role;

-- Required for INSERT ... RETURNING id and rollback cleanup when a later
-- project update fails after the file metadata has been created.
grant select, insert, delete
  on table public.design_project_files
  to service_role;

-- Required by the designer-file route to verify assignment and update the
-- project after a preview has been stored.
grant select
  on table public.design_orders
  to service_role;
grant update (progress_percent, status, updated_at)
  on table public.design_orders
  to service_role;

-- Required to prevent preview/final delivery while invoices are outstanding.
grant select
  on table public.design_invoices
  to service_role;

-- Required to detect and complete the active revision after a preview upload.
grant select
  on table public.design_revision_requests
  to service_role;
grant update (status, completed_at)
  on table public.design_revision_requests
  to service_role;

-- Required to publish the preview-upload event to the customer's project portal.
grant insert
  on table public.design_project_events
  to service_role;

commit;

notify pgrst, 'reload schema';

-- Privilege verification. All values should return true.
select
  has_table_privilege('service_role', 'public.design_project_files', 'SELECT') as files_select,
  has_table_privilege('service_role', 'public.design_project_files', 'INSERT') as files_insert,
  has_table_privilege('service_role', 'public.design_project_files', 'DELETE') as files_delete,
  has_table_privilege('service_role', 'public.design_orders', 'SELECT') as orders_select,
  has_column_privilege('service_role', 'public.design_orders', 'status', 'UPDATE') as orders_status_update,
  has_column_privilege('service_role', 'public.design_orders', 'progress_percent', 'UPDATE') as orders_progress_update,
  has_table_privilege('service_role', 'public.design_invoices', 'SELECT') as invoices_select,
  has_table_privilege('service_role', 'public.design_revision_requests', 'SELECT') as revisions_select,
  has_column_privilege('service_role', 'public.design_revision_requests', 'completed_at', 'UPDATE') as revisions_completed_at_update,
  has_table_privilege('service_role', 'public.design_project_events', 'INSERT') as events_insert;
