-- Kiki Kreator Jasa Desain: client testimonials with admin moderation.
begin;
create table if not exists public.design_testimonials (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references public.design_orders(id) on delete cascade,
  customer_name text not null,
  service_name_snapshot text not null,
  rating smallint not null check (rating between 1 and 5),
  testimonial text not null check (char_length(trim(testimonial)) between 20 and 1200),
  status text not null default 'pending' check (status in ('pending','published','rejected')),
  submitted_at timestamptz not null default now(),
  moderated_at timestamptz,
  moderated_by uuid references auth.users(id) on delete set null
);
create index if not exists design_testimonials_public_idx
  on public.design_testimonials(status, submitted_at desc);
alter table public.design_testimonials enable row level security;
revoke all on public.design_testimonials from anon, authenticated;
grant select on public.design_testimonials to anon, authenticated;
drop policy if exists "Published design testimonials are public" on public.design_testimonials;
create policy "Published design testimonials are public"
  on public.design_testimonials for select
  to anon, authenticated
  using (status = 'published');
commit;

-- Add an explicit client-consent stage before billing any paid revision.
begin;
alter table public.design_revision_requests
  drop constraint if exists design_revision_requests_status_check;
alter table public.design_revision_requests
  add constraint design_revision_requests_status_check
  check (status in ('awaiting_payment_approval','submitted','reviewed','in_progress','completed','rejected'));

create unique index if not exists design_invoices_revision_request_unique
  on public.design_invoices(revision_request_id)
  where revision_request_id is not null;
grant all on public.design_testimonials to service_role;
commit;
