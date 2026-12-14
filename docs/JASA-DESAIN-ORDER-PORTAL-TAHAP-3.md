# Kiki Kreator — Jasa Desain: Pemesanan, Kalender, dan Portal Proyek

Dokumen ini menjelaskan implementasi tahap transaksi Jasa Desain. Semua tabel dan rute menggunakan prefiks khusus `design_` dan tidak mengubah tabel Kelas Desain.

## 1. Arsitektur akses

### Publik
- `/jasa-desain` — dashboard ringkasan publik dan aktivitas desain.
- `/jasa-desain/layanan` — katalog seluruh layanan.
- `/jasa-desain/layanan/[slug]` — detail layanan dan paket.
- `/jasa-desain/pesan` — formulir brief dan permintaan desain.
- `/jasa-desain/kalender` — kalender ketersediaan umum.
- `/jasa-desain/lacak` — akses portal dengan kode proyek + nomor WhatsApp.

### Portal konsumen privat
- `/jasa-desain/proyek` — ringkasan proyek, kalender proyek, invoice, pembayaran, revisi, dan file.
- Portal hanya dapat dibuka setelah kode proyek dan nomor WhatsApp cocok. Tidak menggunakan OTP.
- Setelah cocok, server membuat sesi acak 12 jam dalam cookie `HttpOnly`, `SameSite=Lax`, dan `Secure` pada production. Token sesi disimpan dalam bentuk hash.
- Percobaan lacak dibatasi 8 kali per 15 menit per hash IP.

### Admin
- `/jasa-desain/admin/pesanan` — tinjau permintaan, tetapkan desainer, tanggal mulai, target selesai, dan terbitkan invoice DP.
- `/jasa-desain/admin/proyek` — daftar proyek aktif dan penerbitan invoice pelunasan setelah konsumen menyetujui preview.
- `/jasa-desain/admin/invoice` — verifikasi bukti pembayaran.
- `/jasa-desain/admin/katalog` — kategori dan paket harga.
- `/jasa-desain/admin/kalender` — kapasitas slot kalender umum.
- `/jasa-desain/admin/tim` — profil desainer, spesialisasi, kapasitas, dan akun login.
- `/jasa-desain/admin/pengaturan` — persentase DP dan rentang kalender publik.

### Desainer
- `/jasa-desain/desainer` — daftar penugasan, brief, catatan revisi, progres, dan unggah preview/file final.
- Desainer harus memiliki akun Supabase dan `auth_user_id` yang ditautkan pada profil tim oleh admin.

## 2. Alur transaksi

1. Konsumen membuka `/jasa-desain/layanan`, memilih kategori dan paket, atau memilih custom quotation.
2. Konsumen mengisi nama, domisili, nomor WhatsApp, email opsional, brief dinamis, tautan/file referensi privat, serta preferensi tanggal mulai dan target selesai. Konsumen tidak memilih desainer; penugasan sepenuhnya ditentukan admin.
3. Sistem membuat `design_order_requests` dengan nomor permintaan `REQ-...`. Nomor ini bukan kode proyek dan tidak membuka portal.
4. Admin meninjau brief, memilih desainer, menetapkan tanggal mulai dan target selesai. Untuk custom quotation, admin mengisi harga, output, estimasi, kuota revisi, dan biaya revisi tambahan.
5. Fungsi database membuat `design_orders` dan invoice DP dalam satu transaksi. Pada saat itulah `project_code` `KKD-YYMMDD-XXXXXXXX` dibuat.
6. Admin menyampaikan kode proyek dan invoice DP kepada konsumen melalui WhatsApp secara manual.
7. Konsumen membuka `/jasa-desain/lacak`, memasukkan kode proyek dan nomor WhatsApp terdaftar. Jika cocok, portal privat dibuka.
8. Setelah DP diverifikasi, status proyek menjadi terjadwal.
9. Desainer mengunggah preview. Status menjadi menunggu pemeriksaan konsumen.
10. Konsumen dapat mengajukan revisi. Revisi gratis mengikuti paket; revisi di luar kuota otomatis membuat invoice biaya tambahan sesuai nilai yang diatur admin.
11. Konsumen menyetujui preview. Admin kemudian menerbitkan invoice pelunasan.
12. Setelah pelunasan diverifikasi, proyek menunggu file final. Desainer mengunggah file final; status proyek menjadi selesai.

## 3. Dua kalender

- Kalender umum menggunakan `design_calendar_capacity` dan agregasi proyek aktif. Hanya menampilkan jumlah slot/status tersedia, terbatas, penuh, atau belum diatur. Tidak menampilkan identitas, nama klien, kode proyek, maupun detail order.
- Kalender privat menggunakan tanggal proyek dan `design_project_events` untuk menampilkan mulai, target selesai, dan agenda proyek milik konsumen tersebut.
- Admin perlu mengatur kapasitas tanggal melalui menu Kapasitas Kalender. Proyek aktif dihitung sebagai slot terpakai pada setiap tanggal yang berada di antara tanggal mulai dan target selesai.

## 4. Database dan migration

Jalankan migration secara berurutan di Supabase SQL Editor:

1. `supabase/migrations/20261210_jasa_desain_public_catalog.sql` — jika belum pernah dijalankan.
2. `supabase/migrations/20261210_jasa_desain_orders_portal.sql`.

Migration kedua menambahkan tabel:
- `design_team_members`
- `design_service_settings`
- `design_calendar_capacity`
- `design_order_requests`
- `design_orders`
- `design_invoices`
- `design_project_events`
- `design_revision_requests`
- `design_project_files`
- `design_project_access_sessions`
- `design_project_access_attempts`

Migration juga menambahkan biaya revisi tambahan pada `design_packages`, fungsi agregasi kalender dan direktori desainer publik, fungsi pembuatan proyek + invoice DP, RLS, indeks, trigger, dan private storage bucket `design-project-private`.

Migration tambahan `20261210_jasa_desain_public_dashboard.sql` menambahkan agregat dashboard publik dan fungsi aktivitas proyek yang hanya mengembalikan field publik. Jalankan setelah migration order portal. Kolom `design_orders.show_in_public_activity` default `false`; admin harus mengizinkan publikasi proyek pada workspace admin.

## 5. Environment

Server routes yang membuat pesanan, sesi portal, dan unggahan privat menggunakan `createServiceRoleClient()` yang sudah ada pada project. Pastikan `.env.local` memiliki:

```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
```

`SUPABASE_SERVICE_ROLE_KEY` hanya boleh berada di server dan tidak boleh menggunakan prefiks `NEXT_PUBLIC_`. Jangan kirim atau commit `.env.local`.

## 6. Pengujian manual setelah migration

1. Admin membuka menu Tim Desainer, menambahkan desainer, mengisi UUID akun Supabase jika desainer akan login, dan mengaktifkan profil publik jika ingin ditampilkan kepada konsumen.
2. Admin mengatur DP dan kapasitas kalender.
3. Pastikan kalender umum menampilkan status tanggal yang sudah diatur.
4. Buka layanan yang memiliki paket aktif, pilih paket, isi brief, dan kirim permintaan.
5. Pastikan permintaan muncul pada menu Permintaan Pesanan.
6. Admin tetapkan desainer dan tanggal. Untuk custom quotation, isi semua rincian custom.
7. Terbitkan invoice DP. Pastikan kode proyek dan nomor invoice muncul pada hasil admin.
8. Masukkan kode proyek dan nomor WhatsApp yang benar di halaman Lacak. Uji juga pasangan yang salah.
9. Unggah bukti DP melalui portal, lalu verifikasi melalui menu Verifikasi Pembayaran.
10. Login sebagai desainer yang telah ditautkan. Perbarui progres dan unggah preview.
11. Konsumen mengajukan revisi atau menyetujui preview.
12. Admin menerbitkan invoice pelunasan, konsumen mengunggah bukti, admin memverifikasi, desainer mengunggah file final.
13. Uji desktop, tablet, dan mobile.

## 7. Batasan tahap ini

- Pengiriman kode proyek dan invoice melalui WhatsApp masih dilakukan manual oleh admin; belum ada integrasi WhatsApp Business API.
- Konsumen memakai kode proyek + nomor WhatsApp tanpa OTP sesuai keputusan produk. Ini lebih sederhana, tetapi lebih lemah daripada OTP. Implementasi menambahkan rate limit, kode acak, cookie HttpOnly, sesi hash, dan private storage; jangan mengirim kode proyek ke pihak yang tidak berwenang.
- Form awal menerima tautan referensi serta maksimal 5 file JPG, PNG, WEBP, atau PDF (maksimal 10 MB per file dan 25 MB total). File disimpan privat pada bucket `design-project-private` di folder `order-requests/`; admin melihatnya melalui signed URL berdurasi terbatas.
- Kalender umum memakai kapasitas slot yang diatur admin per tanggal; belum ada penjadwalan otomatis multi-desainer berdasarkan durasi/jenis pekerjaan.
- Dashboard analitik pendapatan dan laporan keuangan lengkap belum termasuk tahap ini.
- Build produksi dan koneksi ke project Supabase aktual harus diverifikasi pada komputer pemilik project setelah dependency terpasang dan migration dijalankan.
