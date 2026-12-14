-- Manual admin entry for genuine historical customer reviews.
-- Reviews remain tied to one completed project and require recorded publication consent.
begin;

alter table public.design_testimonials
  add column if not exists source text not null default 'client_portal',
  add column if not exists source_note text,
  add column if not exists consent_confirmed_at timestamptz,
  add column if not exists created_by_admin uuid references auth.users(id) on delete set null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'design_testimonials_source_check'
      and conrelid = 'public.design_testimonials'::regclass
  ) then
    alter table public.design_testimonials
      add constraint design_testimonials_source_check
      check (source in ('client_portal', 'admin_manual'));
  end if;
end $$;

update public.design_testimonials
set source = 'client_portal'
where source is null or source = '';

create index if not exists design_testimonials_source_idx
  on public.design_testimonials(source, submitted_at desc);

-- Keep internal provenance and consent metadata private from public API roles.
revoke select on public.design_testimonials from anon, authenticated;
grant select (id, customer_name, service_name_snapshot, rating, testimonial, status, submitted_at)
  on public.design_testimonials to anon, authenticated;
grant all on public.design_testimonials to service_role;

commit;
