-- Jalankan SEKALI setelah set_fixed_design_preview.sql (Admin Satu Pintu V3).
-- Mengunci identitas login desainer asli yang sudah terhubung ke profil Kiki.
-- Tidak membuat akun, mengubah role, memindahkan proyek, atau mengaktifkan
-- desainer yang nonaktif. Jika konfigurasi tidak valid, transaksi dibatalkan.
BEGIN;
SET LOCAL search_path = pg_catalog, public, pg_temp;

ALTER TABLE public.kcc_fixed_design_preview
  ADD COLUMN IF NOT EXISTS designer_auth_user_id uuid;

DO $bind$
DECLARE
  binding_count integer;
  owner_id uuid;
  target_team uuid;
  target_user uuid;
  already_pinned uuid;
BEGIN
  SELECT count(*) INTO binding_count FROM public.kcc_fixed_design_preview;
  IF binding_count <> 1 THEN
    RAISE EXCEPTION 'Harus ada tepat satu ikatan admin ke profil Kiki. Periksa set_fixed_design_preview.sql.';
  END IF;

  SELECT m.admin_user_id, m.designer_id, m.designer_auth_user_id, t.auth_user_id
    INTO owner_id, target_team, already_pinned, target_user
  FROM public.kcc_fixed_design_preview m
  JOIN public.design_team_members t ON t.id = m.designer_id
  JOIN public.jasa_design_staff s ON s.user_id = t.auth_user_id
  JOIN auth.users u ON u.id = t.auth_user_id
  WHERE lower(btrim(t.display_name)) = 'kiki'
    AND t.is_active = true AND s.is_active = true AND s.role::text = 'designer'
    AND u.email_confirmed_at IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = m.admin_user_id AND r.role::text = 'admin')
    AND EXISTS (SELECT 1 FROM public.kcc_design_admin_grants g WHERE g.user_id = m.admin_user_id AND g.is_active = true)
    AND NOT EXISTS (
      SELECT 1 FROM public.design_team_members other
      WHERE other.auth_user_id = t.auth_user_id AND other.id <> t.id AND other.is_active = true
    );

  IF target_user IS NULL THEN
    RAISE EXCEPTION 'Profil Kiki harus terhubung ke satu akun desainer aktif yang sudah mengonfirmasi email.';
  END IF;

  IF already_pinned IS NOT NULL AND already_pinned <> target_user THEN
    RAISE EXCEPTION 'Identitas login profil Kiki telah berubah. Ikatan lama tidak diganti otomatis.';
  END IF;

  UPDATE public.kcc_fixed_design_preview
  SET designer_auth_user_id = target_user
  WHERE admin_user_id = owner_id AND designer_id = target_team
    AND designer_auth_user_id IS NULL;
END
$bind$;

-- Only the verified shared admin can resolve their own pinned account.
-- Both the originally pinned profile and login UUID must still match.
CREATE OR REPLACE FUNCTION public.kcc_get_fixed_design_switch_account()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $read$
  SELECT m.designer_auth_user_id
  FROM public.kcc_fixed_design_preview m
  JOIN public.design_team_members t ON t.id = m.designer_id
    AND t.auth_user_id = m.designer_auth_user_id
  JOIN public.jasa_design_staff s ON s.user_id = m.designer_auth_user_id
  JOIN auth.users u ON u.id = m.designer_auth_user_id
  WHERE m.admin_user_id = auth.uid()
    AND public.kcc_has_shared_design_admin()
    AND t.is_active = true AND s.is_active = true AND s.role::text = 'designer'
    AND u.email_confirmed_at IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.design_team_members other
      WHERE other.auth_user_id = t.auth_user_id AND other.id <> t.id AND other.is_active = true
    )
$read$;

REVOKE ALL ON FUNCTION public.kcc_get_fixed_design_switch_account() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.kcc_get_fixed_design_switch_account() TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;

-- Verifikasi: tepat satu baris, profil Kiki dan status login terhubung true.
SELECT t.display_name AS desainer, u.email AS email_login_desainer,
       m.designer_auth_user_id IS NOT NULL AS login_terkunci
FROM public.kcc_fixed_design_preview m
JOIN public.design_team_members t ON t.id = m.designer_id
JOIN auth.users u ON u.id = m.designer_auth_user_id;
