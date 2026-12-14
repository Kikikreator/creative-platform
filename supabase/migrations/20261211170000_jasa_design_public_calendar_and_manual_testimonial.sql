-- Kiki Kreator Jasa Desain: consent-based public schedule and manual testimonials.
-- Existing projects remain hidden from the public calendar unless the customer opted in.
begin;

alter table public.design_order_requests
  add column if not exists public_calendar_opt_in boolean not null default false;

alter table public.design_orders
  add column if not exists public_calendar_opt_in boolean not null default false;

create index if not exists design_orders_public_calendar_idx
  on public.design_orders(start_date, target_completion_date)
  where public_calendar_opt_in = true;

create or replace function public.copy_design_public_calendar_consent()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_opt_in boolean := false;
begin
  select coalesce(r.public_calendar_opt_in, false)
    into v_opt_in
  from public.design_order_requests r
  where r.id = new.request_id;
  new.public_calendar_opt_in := coalesce(v_opt_in, false);
  return new;
end;
$$;

drop trigger if exists design_orders_copy_calendar_consent on public.design_orders;
create trigger design_orders_copy_calendar_consent
before insert on public.design_orders
for each row execute function public.copy_design_public_calendar_consent();

-- Historical manual reviews do not always have an order row in this system.
-- Keep portal reviews linked to their project, while allowing admin-entered
-- historical reviews to have a verified name, region and service description.
alter table public.design_testimonials
  alter column project_id drop not null,
  add column if not exists customer_city text not null default '';

alter table public.design_testimonials
  drop constraint if exists design_testimonials_project_id_key;

create unique index if not exists design_testimonials_project_id_unique_idx
  on public.design_testimonials(project_id)
  where project_id is not null;

revoke select on public.design_testimonials from anon, authenticated;
grant select (id, customer_name, customer_city, service_name_snapshot, rating, testimonial, status, submitted_at)
  on public.design_testimonials to anon, authenticated;
grant all on public.design_testimonials to service_role;

commit;
