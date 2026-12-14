-- KIKI KREATOR - JASA DESAIN: MANUAL DESIGNER ACCOUNTS
-- Admin creates designer credentials directly; no invitation email is sent.
-- Email remains the recovery/contact email and is used internally by Supabase Auth.
-- This migration is isolated to the Jasa Desain staff registry.

begin;

alter table public.jasa_design_staff
  add column if not exists username text,
  add column if not exists recovery_email text;

-- Backfill usernames for existing Jasa Desain admins/designers so they can
-- continue logging in with their email and can also use the generated username.
with source as (
  select
    s.user_id,
    coalesce(
      nullif(left(regexp_replace(lower(split_part(u.email, '@', 1)), '[^a-z0-9._-]', '', 'g'), 32), ''),
      'staff_' || left(replace(s.user_id::text, '-', ''), 8)
    ) as base_username,
    u.email as auth_email
  from public.jasa_design_staff s
  left join auth.users u on u.id = s.user_id
), ranked as (
  select
    user_id,
    base_username,
    auth_email,
    row_number() over (partition by base_username order by user_id) as row_number,
    count(*) over (partition by base_username) as duplicate_count
  from source
)
update public.jasa_design_staff s
set
  username = case
    when ranked.duplicate_count = 1 then left(ranked.base_username, 32)
    else left(ranked.base_username, 23) || '_' || left(replace(ranked.user_id::text, '-', ''), 8)
  end,
  recovery_email = coalesce(nullif(s.recovery_email, ''), ranked.auth_email),
  updated_at = now()
from ranked
where ranked.user_id = s.user_id
  and (s.username is null or btrim(s.username) = '' or s.recovery_email is null);

-- Ensure every existing staff row has a usable username, including auth users
-- that were originally created with a phone-only identity.
update public.jasa_design_staff
set username = 'staff_' || left(replace(user_id::text, '-', ''), 8), updated_at = now()
where username is null or btrim(username) = '';

alter table public.jasa_design_staff
  alter column username set not null;

alter table public.jasa_design_staff
  drop constraint if exists jasa_design_staff_username_format_check;
alter table public.jasa_design_staff
  add constraint jasa_design_staff_username_format_check
  check (username ~ '^[a-z0-9][a-z0-9._-]{2,31}$');

create unique index if not exists jasa_design_staff_username_unique_idx
  on public.jasa_design_staff (lower(username));

create index if not exists jasa_design_staff_recovery_email_idx
  on public.jasa_design_staff (lower(recovery_email))
  where recovery_email is not null;

comment on column public.jasa_design_staff.username is
  'Unique Jasa Desain login identifier. Password authentication still uses the associated recovery_email internally.';
comment on column public.jasa_design_staff.recovery_email is
  'Private recovery/contact email associated with the Supabase Auth account; never shown in public designer directory.';

-- Keep service-role access narrow to the two Jasa Desain account/profile tables.
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.jasa_design_staff to service_role;
grant select, insert, update, delete on table public.design_team_members to service_role;

commit;
