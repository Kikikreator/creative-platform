# Perubahan integrasi Jasa Desain — 10 Desember 2026

## Perubahan source
- Workspace desainer memiliki filter/menu langsung: Semua tugas, Menunggu revisi, dan Pengiriman desain.
- Admin memiliki halaman Pengawasan Revisi dan menu Rating & Testimoni.
- Portal klien menampilkan menu Rating & Testimoni setelah status proyek `completed`.
- Testimoni terikat ke satu proyek, hanya bisa dikirim melalui sesi portal proyek yang valid, dan dibatasi satu testimoni per proyek.
- Testimoni masuk sebagai `pending`; hanya admin yang dapat menerbitkan atau menolak. Hanya status `published` dibaca di halaman publik.
- Biaya revisi tambahan tidak lagi dibuatkan invoice otomatis saat konsumen mengajukan revisi. Konsumen harus menyetujui biaya terlebih dahulu; invoice baru diterbitkan setelah persetujuan.

## Migration wajib
Jalankan file berikut di Supabase SQL Editor:
`supabase/migrations/20261210200000_jasa_design_testimonials.sql`

Migration ini menambah status `awaiting_payment_approval` pada revisi, unique index invoice revisi, tabel testimoni, dan kebijakan baca publik hanya untuk testimoni yang diterbitkan admin.

## Verifikasi yang masih harus dilakukan di lingkungan proyek
1. Jalankan migration pada database staging terlebih dahulu, lalu production.
2. Jalankan `npm ci`, `npm run lint`, dan `npm run build`.
3. Uji alur lengkap dengan akun admin, desainer, dan portal konsumen yang berbeda.
4. Pastikan storage bucket `design-project-private` tetap private.
5. Uji pengajuan revisi gratis dan revisi berbayar, termasuk menolak/menyetujui biaya, verifikasi invoice, upload preview baru, dan final delivery.
6. Uji testimoni untuk proyek selesai, duplikasi submit, sesi kedaluwarsa, moderasi admin, dan tampilan halaman publik.
7. Uji Kelas Desain untuk memastikan tidak ada regresi.

Catatan: perubahan source dan migration telah ditambahkan ke paket. Database live, konfigurasi environment, Storage policy, dan proses build belum dapat diverifikasi dari arsip ZIP saja.
