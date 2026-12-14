-- Allow the server-side Jasa Desain workflow to update only the fields
-- that a designer is permitted to change. The server action verifies the
-- authenticated designer and assigned_designer_id before using service_role.
-- No direct UPDATE permission is granted to anon or authenticated users.

begin;

grant usage on schema public to service_role;
grant select on table public.design_orders to service_role;
grant update (progress_percent, status, updated_at)
  on table public.design_orders to service_role;

grant select on table public.design_revision_requests to service_role;
grant update (status)
  on table public.design_revision_requests to service_role;

grant select on table public.design_invoices to service_role;
grant insert on table public.design_project_events to service_role;

commit;
