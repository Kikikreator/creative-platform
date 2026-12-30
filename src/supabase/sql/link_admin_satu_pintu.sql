-- KIKI CREATOR CLASS | ADMIN SATU PINTU V3
-- Dibuat berdasarkan export struktur Supabase 30 Desember 2026 (8 fungsi,
-- 25 policy). Jalankan SELURUH file di SQL Editor proyek yang sama.
-- MENGGANTIKAN V1 dan V2. Jangan menjalankan SQL lama setelah ini.
--
-- Hanya 4 fungsi admin yang disesuaikan (1 helper + 3 guard transaksi).
-- 16 policy lama sudah memakai helper pusat. Tidak ada ALTER POLICY,
-- perubahan role designer, password, pesanan, invoice, fee atau revisi.
-- Seluruh perubahan berada dalam satu transaksi; perbedaan struktur
-- atau kegagalan validasi akan menghentikan dan membatalkan transaksi.

BEGIN;
SET LOCAL search_path = pg_catalog, public, pg_temp;

-- Verifikasi fungsi lain dan policy yang menjadi dasar izin admin.
-- Fingerprint dari body fungsi pada CSV; CRLF dan spasi luar dinormalisasi.
-- Tidak mengubah fungsi-fungsi ini.
DO $preflight$
DECLARE
  v_row record;
  v_oid regprocedure;
  v_actual text;
BEGIN
  FOR v_row IN SELECT * FROM (VALUES

    ('public.create_design_project_from_request(uuid,uuid,date,date,bigint,text,text,integer,integer,bigint)', '459cd58217874a915c3bd0d3b7f6dc61'),
    ('public.is_jasa_design_designer()', '161740839d07dd1176cdef4bd1986ec1'),
    ('public.review_design_designer_withdrawal(uuid,text,text)', '22fda17f13cf09304d5acb19683f074d'),
    ('public.verify_design_invoice(uuid,text,text)', '11caebd998cfba2b401a05668ad97a47')
  ) AS expected(signature, fingerprint) LOOP
    v_oid := to_regprocedure(v_row.signature);
    IF v_oid IS NULL THEN
      RAISE EXCEPTION 'Fungsi % belum ditemukan. Tidak ada perubahan disimpan.', v_row.signature;
    END IF;
    SELECT md5(btrim(replace(prosrc, chr(13), ''), E' \n\t')) INTO v_actual
    FROM pg_proc WHERE oid = v_oid::oid;
    IF v_actual IS DISTINCT FROM v_row.fingerprint THEN
      RAISE EXCEPTION 'Fungsi % berubah sejak export CSV. Tidak ada perubahan disimpan. Kirim ulang cek_struktur_admin_satu_pintu.sql.', v_row.signature;
    END IF;
  END LOOP;

  FOR v_row IN SELECT * FROM (VALUES
    ('design_calendar_capacity', 'design_capacity_admin_all'),
    ('design_designer_earnings', 'design_earnings_admin_all'),
    ('design_designer_withdrawals', 'design_withdrawals_admin_all'),
    ('design_invoices', 'design_invoices_admin_all'),
    ('design_order_requests', 'design_requests_admin_all'),
    ('design_orders', 'design_orders_admin_all'),
    ('design_packages', 'design_packages_admin_write'),
    ('design_project_events', 'design_events_admin_all'),
    ('design_project_files', 'design_files_admin_all'),
    ('design_revision_requests', 'design_revisions_admin_all'),
    ('design_service_settings', 'design_settings_admin_all'),
    ('design_services', 'design_services_admin_write'),
    ('design_team_members', 'design_team_admin_all'),
    ('jasa_design_staff', 'jasa_design_staff_admin_all')
  ) AS expected(tablename, policyname) LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies p
      WHERE p.schemaname = 'public'
        AND p.tablename = v_row.tablename
        AND p.policyname = v_row.policyname
        AND p.cmd = 'ALL'
        AND 'authenticated'::name = ANY(p.roles)
        AND regexp_replace(p.qual, '[[:space:]()]', '', 'g') IN ('is_jasa_design_admin','public.is_jasa_design_admin')
        AND regexp_replace(p.with_check, '[[:space:]()]', '', 'g') IN ('is_jasa_design_admin','public.is_jasa_design_admin')
    ) THEN
      RAISE EXCEPTION 'Policy % pada % berbeda dari CSV. Tidak ada perubahan disimpan.', v_row.policyname, v_row.tablename;
    END IF;
  END LOOP;
END
$preflight$;

-- Tabel grant independen. Tidak bisa diubah oleh browser/API, termasuk admin.
CREATE TABLE IF NOT EXISTS public.kcc_design_admin_grants (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  is_active boolean NOT NULL DEFAULT true,
  granted_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.kcc_design_admin_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.kcc_design_admin_grants FROM PUBLIC, anon, authenticated, service_role;

-- Hanya menguji UUID dari sesi auth yang valid, bukan UUID kiriman client.
-- Hak admin Kelas Desain AND grant eksplisit wajib sama-sama aktif.
CREATE OR REPLACE FUNCTION public.kcc_has_shared_design_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $kcc$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.kcc_design_admin_grants a
      JOIN public.user_roles r ON r.user_id = a.user_id
      WHERE a.user_id = auth.uid()
        AND a.is_active = true
        AND r.role::text = 'admin'
    );
$kcc$;
REVOKE ALL ON FUNCTION public.kcc_has_shared_design_admin() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.kcc_has_shared_design_admin() TO anon, authenticated, service_role;

-- Patch empat fungsi PERSIS dari hasil export CSV, bukan pencarian/regex
-- pada seluruh schema. Ambil definisi live, cek fingerprint, dan ganti
-- sekali saja guard yang diketahui. CREATE OR REPLACE menjaga owner,
-- signature, grant/ACL, SECURITY DEFINER dan atribut fungsi lama.
-- Body selain guard (termasuk CRLF) tidak disentuh. Aman dijalankan ulang.
DO $patch$
DECLARE
  v_row record;
  v_oid regprocedure;
  v_body text;
  v_definition text;
  v_current_hash text;
  v_old text;
  v_new text;
  v_pos integer;
  v_security_definer boolean;
BEGIN
  FOR v_row IN SELECT * FROM (VALUES

    (1, 'public.is_jasa_design_admin()', '1f34b88878e607483bc96e94a2df5210', 'a7008708853bbbf92fdf81647c45e800',
$old$  select exists (
    select 1 from public.jasa_design_staff s
    where s.user_id = auth.uid()
      and s.role = 'admin'
      and s.is_active = true
  );$old$,
$new$  select exists (
    select 1 from public.jasa_design_staff s
    where s.user_id = auth.uid()
      and s.role = 'admin'
      and s.is_active = true
  ) OR public.kcc_has_shared_design_admin();$new$),
    (2, 'public.admin_confirm_design_final_delivery(uuid)', '606f57d7513410e7c8bc327dc2a96fc9', '5ccd14546f564941c20fa1e263d01729',
$old$if v_user_id is null or not exists (
    select 1
      from public.jasa_design_staff staff
     where staff.user_id = v_user_id
       and staff.role = 'admin'
       and staff.is_active = true
  ) then$old$,
$new$if v_user_id is null or not public.is_jasa_design_admin() then$new$),
    (3, 'public.design_confirm_final_delivery_v2(uuid)', '3ecc272164e3ddc2fb0eb8f6a9ebecdd', '66364f4911b1f3e30606ccc69d409dcd',
$old$if not exists(select 1 from public.jasa_design_staff where user_id=auth.uid() and role='admin' and is_active) then$old$,
$new$if not public.is_jasa_design_admin() then$new$),
    (4, 'public.design_verify_invoice_v2(uuid,text,text)', '3d23d28c01518d51baeae938fbee9d27', '044005e63162be5c7a80f4aec64eb23f',
$old$if not exists(select 1 from public.jasa_design_staff where user_id=auth.uid() and role='admin' and is_active) then$old$,
$new$if not public.is_jasa_design_admin() then$new$)
  ) AS patches(ord, signature, old_hash, new_hash, old_guard, new_guard)
  ORDER BY ord LOOP
    v_oid := to_regprocedure(v_row.signature);
    IF v_oid IS NULL THEN
      RAISE EXCEPTION 'Fungsi % tidak ditemukan. Tidak ada perubahan disimpan.', v_row.signature;
    END IF;

    SELECT prosrc, prosecdef INTO STRICT v_body, v_security_definer
    FROM pg_proc WHERE oid = v_oid::oid;
    IF NOT v_security_definer THEN
      RAISE EXCEPTION 'Atribut SECURITY DEFINER % berbeda dari export. Transaksi dibatalkan.', v_row.signature;
    END IF;
    v_current_hash := md5(btrim(replace(v_body, chr(13), ''), E' \n\t'));

    IF v_current_hash = v_row.new_hash THEN
      RAISE NOTICE 'Sudah V3: %', v_row.signature;
      CONTINUE;
    END IF;
    IF v_current_hash IS DISTINCT FROM v_row.old_hash THEN
      RAISE EXCEPTION 'Definisi % berbeda dari CSV 30 Desember. Kirim ulang hasil diagnostik; tidak ada perubahan disimpan.', v_row.signature;
    END IF;

    v_definition := pg_get_functiondef(v_oid::oid);
    v_old := v_row.old_guard;
    v_new := v_row.new_guard;

    -- Export berisi CRLF pada beberapa body. Pertahankan line-ending asli.
    IF strpos(v_definition, v_old) = 0 THEN
      v_old := replace(v_old, chr(10), chr(13) || chr(10));
      v_new := replace(v_new, chr(10), chr(13) || chr(10));
    END IF;
    v_pos := strpos(v_definition, v_old);
    IF v_pos = 0 OR strpos(substring(v_definition FROM v_pos + length(v_old)), v_old) > 0 THEN
      RAISE EXCEPTION 'Guard % tidak ditemukan tepat satu kali. Transaksi dibatalkan.', v_row.signature;
    END IF;

    EXECUTE overlay(v_definition PLACING v_new FROM v_pos FOR length(v_old));
    SELECT md5(btrim(replace(prosrc, chr(13), ''), E' \n\t')) INTO STRICT v_current_hash
    FROM pg_proc WHERE oid = v_oid::oid;
    IF v_current_hash IS DISTINCT FROM v_row.new_hash THEN
      RAISE EXCEPTION 'Hasil patch % tidak identik dengan body V3 yang diperiksa. Transaksi dibatalkan.', v_row.signature;
    END IF;
    RAISE NOTICE 'Guard V3 sesuai hasil CSV: %', v_row.signature;
  END LOOP;
END
$patch$;

-- Hubungkan hanya akun Kelas Desain yang disebutkan. Role dan status
-- di jasa_design_staff tidak pernah ditulis ulang.
DO $grant$
DECLARE
  v_admin_email text := 'raidatultiski@gmail.com';
  v_id uuid;
  v_email text;
  v_count integer;
  v_designer_active boolean;
BEGIN
  SELECT count(*) INTO v_count
  FROM auth.users u
  WHERE lower(u.email) = lower(trim(v_admin_email))
    AND EXISTS (
      SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id AND r.role::text = 'admin'
    );
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Email admin Kelas Desain pilihan tidak ditemukan tepat satu. Periksa v_admin_email. Transaksi dibatalkan.';
  END IF;
  SELECT u.id, u.email INTO STRICT v_id, v_email
  FROM auth.users u
  WHERE lower(u.email) = lower(trim(v_admin_email))
    AND EXISTS (
      SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id AND r.role::text = 'admin'
    );
  SELECT EXISTS (
    SELECT 1 FROM public.jasa_design_staff s
    WHERE s.user_id = v_id AND s.role::text = 'designer' AND s.is_active = true
  ) INTO v_designer_active;

  INSERT INTO public.kcc_design_admin_grants(user_id, is_active)
  VALUES (v_id, true)
  ON CONFLICT (user_id) DO UPDATE SET is_active = true;

  -- Simulasi read-only selama transaksi untuk menguji auth.uid() dan RLS;
  -- bukan membuat token/login baru dan tidak menjalankan RPC pembayaran.
  PERFORM set_config('request.jwt.claim.sub', v_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
    jsonb_build_object('sub', v_id, 'role', 'authenticated', 'email', v_email)::text, true);
  PERFORM set_config('kcc.v3_expected_designer', v_designer_active::text, true);
  PERFORM set_config('kcc.v3_expected_counts', jsonb_build_object(
    'orders', (SELECT count(*) FROM public.design_orders),
    'invoices', (SELECT count(*) FROM public.design_invoices),
    'earnings', (SELECT count(*) FROM public.design_designer_earnings),
    'withdrawals', (SELECT count(*) FROM public.design_designer_withdrawals)
  )::text, true);
END
$grant$;

-- Empat tabel finansial/proyek diverifikasi pakai authenticated (RLS aktif).
-- Tidak mengubah satu pun record bisnis. Jika hasil beda, rollback.
SET LOCAL ROLE authenticated;
DO $verify$
DECLARE
  expected jsonb := current_setting('kcc.v3_expected_counts')::jsonb;
  actual jsonb;
BEGIN
  IF public.kcc_has_shared_design_admin() IS DISTINCT FROM true
     OR public.is_jasa_design_admin() IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Akun utama belum lolos guard admin satu pintu. Transaksi dibatalkan.';
  END IF;
  IF public.is_jasa_design_designer() IS DISTINCT FROM current_setting('kcc.v3_expected_designer')::boolean THEN
    RAISE EXCEPTION 'Akses designer berbeda dari status aslinya. Transaksi dibatalkan.';
  END IF;
  SELECT jsonb_build_object(
    'orders', (SELECT count(*) FROM public.design_orders),
    'invoices', (SELECT count(*) FROM public.design_invoices),
    'earnings', (SELECT count(*) FROM public.design_designer_earnings),
    'withdrawals', (SELECT count(*) FROM public.design_designer_withdrawals)
  ) INTO actual;
  IF actual IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'Akses baca admin dengan RLS tidak sesuai. Transaksi dibatalkan.';
  END IF;
  RAISE NOTICE 'Akses admin dan RLS cocok; status akses designer tetap.';
END
$verify$;
RESET ROLE;

-- Klaim kosong tidak boleh menghasilkan izin admin. Klaim simulasi lokal
-- hilang saat COMMIT/ROLLBACK, tidak ada perubahan pada akun Auth.
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claim.role', 'anon', true);
SELECT set_config('request.jwt.claims', '{}'::jsonb::text, true);
DO $anon$
BEGIN
  IF public.kcc_has_shared_design_admin() IS DISTINCT FROM false
     OR public.is_jasa_design_admin() IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Guard anonim tidak aman. Transaksi dibatalkan.';
  END IF;
END
$anon$;

COMMIT;

-- Hasil akhir: admin Kelas Desain, role designer tetap, status designer false,
-- akses admin satu pintu true, profil designer tetap ada.
SELECT u.email,
       r.role::text AS role_kelas,
       s.role::text AS role_jasa_desain,
       s.is_active AS status_desainer_lama,
       g.is_active AS akses_admin_satu_pintu,
       EXISTS (SELECT 1 FROM public.design_team_members t WHERE t.auth_user_id = u.id) AS memiliki_profil_desainer
FROM public.kcc_design_admin_grants g
JOIN auth.users u ON u.id = g.user_id
JOIN public.user_roles r ON r.user_id = u.id AND r.role::text = 'admin'
LEFT JOIN public.jasa_design_staff s ON s.user_id = u.id
ORDER BY u.email;
