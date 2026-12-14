# Kiki Kreator — Jasa Desain (Tahap 2: Workspace & Katalog)

## Cakupan implementasi

1. Mengubah `/jasa-desain` menjadi Beranda dashboard publik; katalog khusus dipindahkan ke `/jasa-desain/layanan`.
2. Menambahkan sidebar desktop dan navigasi responsif untuk mobile.
3. Mempertahankan halaman pilihan utama Kiki Kreator (`/`) dan seluruh modul Kelas Desain.
4. Menghubungkan katalog publik dengan tabel `design_services` dan `design_packages`.
5. Menambahkan pencarian dan filter kategori di katalog.
6. Menampilkan jumlah paket dan harga mulai dari nilai paket aktif.
7. Memperbarui halaman detail layanan agar tampil di dalam workspace yang sama.
8. Mempertahankan halaman admin katalog di `/jasa-desain/admin/katalog`.

## Navigasi yang aktif pada tahap ini

- Beranda ringkasan Jasa Desain (`/jasa-desain`).
- Semua layanan (`/jasa-desain/layanan`).
- Kelola katalog (dibatasi pemeriksaan role admin pada halaman server).

Menu pesanan, jadwal desainer, invoice, revisi, dan tracking belum diaktifkan pada tahap ini karena membutuhkan tabel transaksi, tim, kapasitas, dan pembayaran yang akan dibangun pada tahap berikutnya.

## Sumber data

- `design_services`
- `design_packages`

Jika migration katalog belum dijalankan atau database belum tersedia, halaman publik menampilkan kategori dasar sebagai fallback dan tidak mengarang nominal harga.

## File utama

- `src/app/jasa-desain/layout.tsx`
- `src/app/jasa-desain/workspace-shell.tsx`
- `src/app/jasa-desain/workspace-shell.module.css`
- `src/app/jasa-desain/page.tsx`
- `src/app/jasa-desain/service-catalog.tsx`
- `src/app/jasa-desain/service-catalog.module.css`
- `src/app/jasa-desain/layanan/[slug]/page.tsx`
- `src/app/jasa-desain/layanan/[slug]/page.module.css`

## Pengujian yang perlu dilakukan di lingkungan project

1. Jalankan `npm run dev`.
2. Buka `/jasa-desain/layanan`.
3. Uji pencarian dan filter layanan.
4. Buka setiap kartu layanan.
5. Pastikan paket aktif dan harga tampil sesuai database.
6. Buka `/jasa-desain/admin/katalog` dengan akun admin.
7. Pastikan akun non-admin tidak dapat mengelola katalog.
8. Uji lebar desktop, tablet, dan mobile.
9. Pastikan `/`, `/kelas-desain`, `/kelas`, `/admin`, `/mentor`, dan `/dashboard` tetap berjalan.

## Tahap berikutnya

Tahap 3 akan membangun pemesanan konsumen: pemilihan paket, dynamic brief builder per kategori, unggah referensi, dan penyimpanan draft/pesanan. Setelah itu baru ditambahkan tim desainer, kalender kapasitas, penugasan, invoice DP, progres, revisi, dan pelunasan.
