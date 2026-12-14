-- Perbaikan hak akses server-side untuk alur undangan desainer Jasa Desain.
-- Jalankan melalui Supabase Dashboard > SQL Editor sebagai pemilik project.
-- Tidak menonaktifkan RLS dan tidak mengubah akses Kelas Desain.

begin;

grant usage on schema public to service_role;

grant select, insert, update, delete
on table public.jasa_design_staff
to service_role;

grant select, insert, update, delete
on table public.design_team_members
to service_role;

commit;
