-- ============================================================
-- KIKI KREATOR - JASA DESAIN: PUBLIC CATALOG
-- Additive migration. Does not modify Kelas Desain tables.
-- Requires the existing public.is_platform_admin() helper.
-- ============================================================

begin;

create table if not exists public.design_services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  short_description text not null default '',
  description text not null default '',
  icon_key text not null default 'palette',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint design_services_name_not_blank check (length(trim(name)) > 0),
  constraint design_services_slug_not_blank check (length(trim(slug)) > 0)
);

create table if not exists public.design_packages (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.design_services(id) on delete cascade,
  name text not null,
  slug text not null,
  description text not null default '',
  price bigint not null check (price >= 0),
  output_summary text not null,
  estimated_days integer not null check (estimated_days > 0),
  free_revision_count integer not null default 0 check (free_revision_count >= 0),
  deliverable_formats text[] not null default '{}',
  features text[] not null default '{}',
  is_featured boolean not null default false,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint design_packages_name_not_blank check (length(trim(name)) > 0),
  constraint design_packages_slug_not_blank check (length(trim(slug)) > 0),
  constraint design_packages_output_not_blank check (length(trim(output_summary)) > 0),
  constraint design_packages_service_slug_unique unique (service_id, slug)
);

create index if not exists design_services_active_order_idx
  on public.design_services (is_active, sort_order, name);

create index if not exists design_packages_service_active_order_idx
  on public.design_packages (service_id, is_active, sort_order, price);

create or replace function public.set_design_catalog_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists design_services_set_updated_at on public.design_services;
create trigger design_services_set_updated_at
before update on public.design_services
for each row execute function public.set_design_catalog_updated_at();

drop trigger if exists design_packages_set_updated_at on public.design_packages;
create trigger design_packages_set_updated_at
before update on public.design_packages
for each row execute function public.set_design_catalog_updated_at();

alter table public.design_services enable row level security;
alter table public.design_packages enable row level security;

drop policy if exists design_services_public_read on public.design_services;
create policy design_services_public_read
on public.design_services
for select to anon, authenticated
using (is_active = true or public.is_platform_admin());

drop policy if exists design_services_admin_write on public.design_services;
create policy design_services_admin_write
on public.design_services
for all to authenticated
using (public.is_platform_admin())
with check (public.is_platform_admin());

drop policy if exists design_packages_public_read on public.design_packages;
create policy design_packages_public_read
on public.design_packages
for select to anon, authenticated
using (
  is_active = true
  and exists (
    select 1
    from public.design_services s
    where s.id = design_packages.service_id
      and s.is_active = true
  )
  or public.is_platform_admin()
);

drop policy if exists design_packages_admin_write on public.design_packages;
create policy design_packages_admin_write
on public.design_packages
for all to authenticated
using (public.is_platform_admin())
with check (public.is_platform_admin());

revoke all on public.design_services from public;
revoke all on public.design_packages from public;
grant select on public.design_services to anon, authenticated;
grant select on public.design_packages to anon, authenticated;
grant insert, update, delete on public.design_services to authenticated;
grant insert, update, delete on public.design_packages to authenticated;

-- Initial service categories only. Prices and package specifications are
-- intentionally not seeded; the Admin enters real commercial values.
insert into public.design_services
  (name, slug, short_description, description, icon_key, sort_order)
values
  ('Social Media Design', 'social-media-design',
   'Feed, story, carousel, dan konten promosi.',
   'Desain konten media sosial untuk kebutuhan brand, bisnis, dan kampanye digital.',
   'panels', 1),
  ('Poster & Flyer', 'poster-flyer',
   'Materi visual untuk acara, kampanye, dan promosi.',
   'Desain poster dan flyer untuk acara, promosi, pengumuman, dan kebutuhan komunikasi visual.',
   'image', 2),
  ('Banner & Spanduk', 'banner-spanduk',
   'Desain media promosi digital maupun cetak.',
   'Desain banner, spanduk, backdrop, dan media promosi sesuai ukuran serta kebutuhan penggunaan.',
   'megaphone', 3),
  ('Logo & Branding', 'logo-branding',
   'Identitas visual untuk usaha dan produk.',
   'Pengembangan logo dan elemen identitas visual sesuai karakter serta kebutuhan brand.',
   'palette', 4),
  ('Brosur & Katalog', 'brosur-katalog',
   'Materi informasi produk dan layanan.',
   'Desain brosur dan katalog untuk menyajikan informasi produk, layanan, maupun profil usaha.',
   'book', 5),
  ('Packaging & Label', 'packaging-label',
   'Desain kemasan dan label produk.',
   'Desain kemasan dan label dengan memperhatikan informasi produk, ukuran, dan kebutuhan produksi.',
   'package', 6),
  ('Undangan Digital', 'undangan-digital',
   'Undangan digital untuk acara dan kebutuhan personal.',
   'Desain undangan digital untuk acara keluarga, perayaan, maupun kegiatan resmi.',
   'mail', 7)
on conflict (slug) do nothing;

commit;
