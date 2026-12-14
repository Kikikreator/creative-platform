# Perbaikan akses Portal Proyek Jasa Desain

## Penyebab yang ditemukan

Pencarian proyek pada `public.design_orders` sudah berhasil setelah izin SELECT diberikan. Pesan yang sekarang muncul berasal dari langkah berikutnya: penyimpanan sesi ke `public.design_project_access_sessions`.

Migration portal sebelumnya mengaktifkan RLS dan mencabut akses `anon`/`authenticated` pada tabel sesi dan percobaan akses, tetapi belum memberikan privilege tabel yang diperlukan kepada `service_role`. RLS bypass tidak otomatis memberikan privilege SELECT/INSERT/UPDATE pada tabel.

## Langkah pemasangan

1. Backup source project.
2. Di Supabase Dashboard → SQL Editor, jalankan file:
   `supabase/migrations/20261210183000_fix_jasa_design_portal_session_permissions.sql`
3. Pastikan hasil verifikasi di bagian bawah query menunjukkan `true` untuk semua kolom.
4. Ganti file source:
   `src/app/api/jasa-desain/track/route.ts`
   dengan file pada ZIP ini.
5. Restart Next.js lokal (`Ctrl+C`, lalu `npm run dev`).
6. Uji kembali `/jasa-desain/lacak` menggunakan kode proyek dan nomor WhatsApp yang tercetak pada invoice.

## Diagnostik

Jika masih gagal di localhost, route akan menampilkan kode dan pesan database pada respons untuk membantu menemukan penyebab berikutnya. Detail diagnostik hanya ditampilkan saat `NODE_ENV` bukan `production`; tidak dikirim ke konsumen pada deployment produksi.

Jangan pernah memasukkan `SUPABASE_SERVICE_ROLE_KEY` ke variabel `NEXT_PUBLIC_*` atau ke Client Component.
