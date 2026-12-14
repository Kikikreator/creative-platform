-- Kiki Kreator Jasa Desain: repair invoice columns used by customer payment-proof upload.
-- Additive and idempotent. Does not touch Kelas Desain tables.
begin;

alter table public.design_invoices
  add column if not exists payment_method text,
  add column if not exists payment_reference text,
  add column if not exists proof_path text,
  add column if not exists verified_by uuid references auth.users(id) on delete set null,
  add column if not exists verified_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

-- A previous deployment may have created design_invoices before the latest
-- payment workflow. Keep all currently-used invoice types and explicitly allow
-- the full-payment type used by the portal.
do $$
declare
  v_constraint record;
  v_allowed text;
begin
  for v_constraint in
    select conname
    from pg_constraint
    where conrelid = 'public.design_invoices'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%invoice_type%'
  loop
    execute format('alter table public.design_invoices drop constraint %I', v_constraint.conname);
  end loop;

  select string_agg(quote_literal(value), ', ' order by value)
    into v_allowed
  from (
    select unnest(array['dp','full','final','revision','additional']::text[]) as value
    union
    select distinct invoice_type::text as value
    from public.design_invoices
    where invoice_type is not null
  ) allowed_types;

  execute format(
    'alter table public.design_invoices add constraint design_invoices_invoice_type_check check (invoice_type in (%s))',
    v_allowed
  );
end;
$$;

-- Ensure proof_submitted is accepted even if an older invoice status check was
-- retained by CREATE TABLE IF NOT EXISTS during an earlier deployment. Existing
-- legacy values are preserved in the allowed set rather than invalidating data.
do $$
declare
  v_constraint record;
  v_allowed text;
begin
  for v_constraint in
    select conname
    from pg_constraint
    where conrelid = 'public.design_invoices'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.design_invoices drop constraint %I', v_constraint.conname);
  end loop;

  select string_agg(quote_literal(value), ', ' order by value)
    into v_allowed
  from (
    select unnest(array['unpaid','proof_submitted','paid','rejected','void']::text[]) as value
    union
    select distinct status::text as value
    from public.design_invoices
    where status is not null
  ) allowed_statuses;

  execute format(
    'alter table public.design_invoices add constraint design_invoices_status_check check (status in (%s))',
    v_allowed
  );
end;
$$;

create index if not exists design_invoices_project_status_created_idx
  on public.design_invoices(project_id, status, created_at desc);

notify pgrst, 'reload schema';
commit;
