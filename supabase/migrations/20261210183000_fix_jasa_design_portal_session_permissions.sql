-- KIKI KREATOR - JASA DESAIN PORTAL SESSION PERMISSIONS
-- The portal lookup now reads design_orders successfully, but creating the
-- private portal session also requires explicit table privileges for service_role.
-- This migration is narrow and does not change RLS policies or expose data publicly.

begin;

grant usage on schema public to service_role;

grant select, insert, update
  on table public.design_project_access_sessions
  to service_role;

grant select, insert
  on table public.design_project_access_attempts
  to service_role;

-- The attempts table uses an identity column. Grant the sequence permission
-- required when the server inserts an attempt without supplying its id.
do $$
declare
  v_sequence text;
begin
  v_sequence := pg_get_serial_sequence('public.design_project_access_attempts', 'id');
  if v_sequence is not null then
    execute format('grant usage, select on sequence %s to service_role', v_sequence);
  end if;
end;
$$;

commit;

-- Verify the exact privileges required by the portal route.
select
  has_table_privilege('service_role', 'public.design_project_access_sessions', 'SELECT') as sessions_select,
  has_table_privilege('service_role', 'public.design_project_access_sessions', 'INSERT') as sessions_insert,
  has_table_privilege('service_role', 'public.design_project_access_sessions', 'UPDATE') as sessions_update,
  has_table_privilege('service_role', 'public.design_project_access_attempts', 'SELECT') as attempts_select,
  has_table_privilege('service_role', 'public.design_project_access_attempts', 'INSERT') as attempts_insert,
  has_sequence_privilege(
    'service_role',
    pg_get_serial_sequence('public.design_project_access_attempts', 'id'),
    'USAGE'
  ) as attempts_sequence_usage;
