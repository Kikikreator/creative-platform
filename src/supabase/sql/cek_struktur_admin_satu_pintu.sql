-- DIAGNOSTIK READ-ONLY: hanya jalankan bila link_admin_satu_pintu.sql gagal.
-- Export hasil ke CSV dan kirimkan (tidak mengambil isi tabel bisnis).
-- Berisi definisi izin/RPC Jasa Desain yang memang sudah terpasang.
SELECT 'policy' AS jenis,
       format('%I.%I / %I', schemaname, tablename, policyname) AS objek,
       format('CMD=%s; ROLES=%s; USING=%s; WITH CHECK=%s',
          cmd, roles, coalesce(qual, 'NULL'), coalesce(with_check, 'NULL')) AS definisi
FROM pg_policies
WHERE (schemaname = 'public' AND (tablename LIKE 'design\_%' ESCAPE '\' OR tablename = 'jasa_design_staff'))
   OR (schemaname = 'storage' AND tablename = 'objects'
       AND (policyname ~* 'design' OR coalesce(qual, '') ~* 'design-project' OR coalesce(with_check, '') ~* 'design-project'))
UNION ALL
SELECT 'function', p.oid::regprocedure::text, pg_get_functiondef(p.oid)
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.prokind = 'f'
  AND (p.prosrc ~* '\mjasa_design_staff\M'
       OR p.proname IN ('create_design_project_from_request','verify_design_invoice','admin_confirm_design_final_delivery','review_design_designer_withdrawal','design_verify_invoice_v2','design_confirm_final_delivery_v2')
       OR p.proname ~* '(design.*(admin|role|staff)|(admin|role|staff).*design)')
ORDER BY jenis, objek;
