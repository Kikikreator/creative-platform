-- Allow the server-only service_role used by the authenticated customer portal
-- route to move an invoice from unpaid/rejected to proof_submitted.
-- This is not granted to anon and does not change the existing authenticated
-- grants or the table's RLS policies.
begin;

grant update on table public.design_invoices to service_role;

notify pgrst, 'reload schema';
commit;
