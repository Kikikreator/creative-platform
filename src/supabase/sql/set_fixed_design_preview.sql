-- Kiki Creator Class / Jasa Desain — Pengujian tetap
-- Jalankan setelah SQL Admin Satu Pintu V3 berhasil.
-- Mengikat admin lama kepada satu profil desainer Kiki yang sudah ada.
-- Tidak membuat akun, proyek, pembayaran, invoice, atau role baru.
-- Proyek klien dummy ada di kode aplikasi saja, bukan database.
BEGIN;
SET LOCAL search_path = pg_catalog, public, pg_temp;

CREATE TABLE IF NOT EXISTS public.kcc_fixed_design_preview (
  admin_user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  designer_id uuid NOT NULL REFERENCES public.design_team_members(id) ON DELETE CASCADE,
  configured_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.kcc_fixed_design_preview ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.kcc_fixed_design_preview FROM PUBLIC, anon, authenticated, service_role;

DO $bind$
DECLARE
  v_admin_email text := 'raidatultiski@gmail.com'; -- akun utama yang digunakan di V3
  v_designer_name text := 'Kiki';                 -- nama persis profil desainer asli
  v_admin_id uuid;
  v_team_id uuid;
  v_matches integer;
BEGIN
  SELECT count(*) INTO v_matches
    FROM auth.users u
    WHERE lower(btrim(u.email)) = lower(btrim(v_admin_email))
      AND EXISTS (
        SELECT 1 FROM public.user_roles r
        WHERE r.user_id = u.id AND r.role::text = 'admin'
      )
      AND EXISTS (
        SELECT 1 FROM public.kcc_design_admin_grants g
        WHERE g.user_id = u.id AND g.is_active = true
      );
  IF v_matches <> 1 THEN
    RAISE EXCEPTION 'Admin Satu Pintu V3 belum ditemukan atau tidak aktif. Periksa v_admin_email; tidak ada perubahan disimpan.';
  END IF;

  SELECT u.id INTO STRICT v_admin_id
    FROM auth.users u
    WHERE lower(btrim(u.email)) = lower(btrim(v_admin_email))
      AND EXISTS (
        SELECT 1 FROM public.user_roles r
        WHERE r.user_id = u.id AND r.role::text = 'admin'
      )
      AND EXISTS (
        SELECT 1 FROM public.kcc_design_admin_grants g
        WHERE g.user_id = u.id AND g.is_active = true
      );

  -- Jangan mencari nama lagi jika sudah terikat. Rerun tidak mengganti akun
  -- yang ditetapkan, termasuk jika profil lain bernama Kiki ditambahkan.
  IF EXISTS (
    SELECT 1 FROM public.kcc_fixed_design_preview m
    WHERE m.admin_user_id = v_admin_id
  ) THEN
    RETURN;
  END IF;

  SELECT count(*) INTO v_matches
    FROM public.design_team_members t
    WHERE lower(btrim(t.display_name)) = lower(btrim(v_designer_name));

  IF v_matches <> 1 THEN
    RAISE EXCEPTION 'Ditemukan % profil dengan nama persis Kiki. Harus tepat satu; data asli tidak diubah. Periksa tabel design_team_members terlebih dahulu.', v_matches;
  END IF;

  -- Aktif maupun nonaktif dapat dipratinjau oleh pemilik admin.
  -- Tidak mengubah status profil atau auth_user_id.
  SELECT t.id INTO STRICT v_team_id
    FROM public.design_team_members t
    WHERE lower(btrim(t.display_name)) = lower(btrim(v_designer_name));

  INSERT INTO public.kcc_fixed_design_preview(admin_user_id, designer_id)
  VALUES (v_admin_id, v_team_id)
  ON CONFLICT (admin_user_id) DO NOTHING;
END
$bind$;

-- Satu-satunya API baca konfigurasi. Sesi sendiri harus merupakan admin V3.
-- Tidak ada parameter identitas dari client dan tidak ada API tulis.
CREATE OR REPLACE FUNCTION public.kcc_get_fixed_design_preview_team()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $read$
  SELECT m.designer_id
  FROM public.kcc_fixed_design_preview m
  WHERE m.admin_user_id = auth.uid()
    AND public.kcc_has_shared_design_admin()
$read$;
REVOKE ALL ON FUNCTION public.kcc_get_fixed_design_preview_team() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.kcc_get_fixed_design_preview_team() TO authenticated;

-- Refresh PostgREST schema cache to make the new read-only RPC available.
NOTIFY pgrst, 'reload schema';
COMMIT;

-- Hasil yang diharapkan: satu baris untuk admin utama dan profil Kiki.
SELECT u.email AS admin_email, t.display_name AS nama_desainer,
       t.id AS id_desainer_tetap, t.is_active AS status_desainer_asli
FROM public.kcc_fixed_design_preview m
JOIN auth.users u ON u.id = m.admin_user_id
JOIN public.design_team_members t ON t.id = m.designer_id
WHERE lower(btrim(u.email)) = lower('raidatultiski@gmail.com');
