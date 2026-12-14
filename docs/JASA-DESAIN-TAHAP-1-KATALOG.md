# Kiki Kreator — Jasa Desain (Tahap 1: Katalog Awal)

> Catatan: dokumen ini mencatat implementasi katalog awal. Setelah pemisahan dashboard publik, katalog aktif berada di `/jasa-desain/layanan`, sedangkan `/jasa-desain` menjadi Beranda ringkasan. Lihat `JASA-DESAIN-TAHAP-1-DASHBOARD-PUBLIK.md` untuk struktur terbaru.

## Cakupan yang ditambahkan

1. Landing page katalog awal Jasa Desain di `/jasa-desain` (struktur awal; kini dipindahkan ke `/jasa-desain/layanan`).
2. Katalog kategori layanan yang dibaca dari database.
3. Halaman detail tiap layanan di `/jasa-desain/layanan/[slug]`.
4. Tampilan paket dan harga berdasarkan paket aktif di database.
5. Pengaturan kategori dan paket khusus admin di `/jasa-desain/admin/katalog`.
6. Migration Supabase khusus katalog Jasa Desain.

## File utama

- `src/app/jasa-desain/page.tsx`
- `src/app/jasa-desain/page.module.css`
- `src/app/jasa-desain/catalog-data.ts`
- `src/app/jasa-desain/layanan/[slug]/page.tsx`
- `src/app/jasa-desain/layanan/[slug]/page.module.css`
- `src/app/jasa-desain/admin/katalog/page.tsx`
- `src/app/jasa-desain/admin/katalog/catalog-manager.tsx`
- `src/app/jasa-desain/admin/katalog/catalog-manager.module.css`
- `src/app/jasa-desain/admin/katalog/actions.ts`
- `supabase/migrations/20261210_jasa_desain_public_catalog.sql`

## Cara mengaktifkan katalog

1. Buka Supabase project Kiki Kreator.
2. Masuk ke SQL Editor.
3. Buka file `supabase/migrations/20261210_jasa_desain_public_catalog.sql`.
4. Jalankan migration satu kali.
5. Pastikan query berhasil.
6. Jalankan aplikasi lokal dengan `npm run dev`.
7. Login menggunakan akun yang sudah memiliki role `admin`.
8. Buka `http://localhost:3000/jasa-desain/admin/katalog`.
9. Periksa tujuh kategori awal. Tambah/edit/nonaktifkan kategori sesuai layanan yang benar-benar dijual.
10. Masuk ke tab **Paket & harga** dan isi harga serta spesifikasi aktual untuk setiap kategori.
11. Buka `/jasa-desain/layanan` untuk memastikan paket aktif tampil pada katalog publik.

## Ketentuan harga

Tidak ada nominal harga contoh yang dimasukkan sebagai harga jual. Admin harus mengisi harga riil. Paket yang belum dibuat tidak akan menampilkan harga palsu; halaman akan menampilkan status paket belum tersedia.

Setiap paket mengharuskan:
- Nama paket.
- Harga rupiah.
- Ringkasan output.
- Estimasi hari kerja.
- Jumlah revisi gratis.

Format file dan daftar fitur dapat ditambahkan.

## Keamanan dan batas perubahan

- Migration hanya menambahkan `design_services`, `design_packages`, indeks, trigger, dan policy terkait.
- Tidak ada tabel Kelas Desain yang diubah.
- Tidak ada migration yang otomatis dijalankan dari aplikasi.
- Pengelolaan katalog dibatasi untuk role admin melalui pemeriksaan server dan RLS `public.is_platform_admin()`.
- Data layanan dan paket aktif dapat dibaca publik.
- Belum ada tabel pesanan, pembayaran, invoice, revisi, atau tim desainer pada tahap ini.

## Tahap berikutnya

Tahap 2: Dynamic Brief Builder, unggah referensi, pilihan desainer/manual, dan pembuatan pesanan. Fitur tersebut akan menggunakan tabel transaksi terpisah dan snapshot harga/paket ketika order dibuat.
