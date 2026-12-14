# Kiki Kreator — Jasa Desain: Tahap 1 Dashboard Konsumen Umum

## Status

**Implementasi source code: selesai.**

**Validasi lingkungan pemilik project: menunggu instalasi dependency, penerapan migration dashboard publik, dan uji browser lokal.**

Tahap ini mengubah area konsumen umum agar Beranda tidak lagi menjadi katalog kedua. Katalog dipindahkan ke `/jasa-desain/layanan`.

## Perubahan

1. `/jasa-desain` menjadi dashboard ringkasan publik.
2. Dashboard menampilkan jumlah layanan aktif, desainer publik yang masih memiliki kapasitas, proyek publik yang sedang berjalan, dan tanggal kapasitas berikutnya.
3. Aktivitas desain menampilkan jenis layanan, nama publik desainer, estimasi hari, target selesai, dan status publik.
4. Data aktivitas hanya berasal dari proyek yang ditandai untuk tampil ke publik dan desainer yang mengaktifkan profil publik.
5. Informasi nama klien, nomor WhatsApp, email, brief, kode proyek, invoice, catatan admin, serta file proyek tidak pernah dikembalikan oleh fungsi publik.
6. `/jasa-desain/layanan` menjadi katalog tujuh kategori dengan pencarian, filter, harga paket aktif, dan tautan ke detail layanan.
7. Kalender umum memiliki ringkasan tanggal tersedia/terbatas/penuh/belum diatur serta panel detail kapasitas tanggal yang dipilih.
8. Kartu promosi “Butuh desain?” di sidebar dihapus.
9. Navigasi desktop, drawer mobile, dan bottom navigation diperbarui agar katalog memiliki rute mandiri.
10. Tautan kembali ke katalog dari halaman detail, formulir, dan lacak diarahkan ke `/jasa-desain/layanan`.

## Migration tambahan

File:

`supabase/migrations/20261210_jasa_desain_public_dashboard.sql`

Migration ini **harus dijalankan setelah**:

1. `20261210_jasa_desain_public_catalog.sql`
2. `20261210_jasa_desain_orders_portal.sql`

Migration tambahan:
- Menambahkan `design_orders.show_in_public_activity` dengan default `false`.
- Membuat RPC `get_design_public_summary()` untuk agregat dashboard.
- Membuat RPC `get_design_public_activity(integer)` untuk ringkasan proyek yang diizinkan tampil publik.
- Memberikan hak eksekusi RPC kepada `anon` dan `authenticated`, tanpa memberi akses langsung ke tabel transaksi privat.

**Penting:** `show_in_public_activity` default `false` agar proyek tidak otomatis dipublikasikan tanpa keputusan admin. Kontrol publikasi per proyek akan dihubungkan pada tahap pengembangan workspace admin. Sampai kontrol itu dibuat dan proyek dipilih admin, bagian aktivitas publik memang menampilkan keadaan kosong, bukan data contoh.

## Rute yang diuji secara statis

- `/jasa-desain`
- `/jasa-desain/layanan`
- `/jasa-desain/layanan/[slug]`
- `/jasa-desain/kalender`
- `/jasa-desain/lacak`

## Pengujian yang telah dilakukan di lingkungan pengembangan

- 43 file TypeScript/TSX pada area Jasa Desain berhasil ditranspilasi untuk pemeriksaan sintaks tanpa diagnostic sintaks.
- Pemeriksaan import relatif: tidak ditemukan import lokal yang hilang.
- Pencarian tautan katalog lama `/jasa-desain#katalog`: tidak ditemukan.
- Kartu “Butuh desain?” telah dihapus dari sidebar.
- Migration dashboard publik diperiksa terhadap struktur tabel `design_orders` dan `design_team_members` pada migration order portal.

## Pengujian yang belum dapat dilakukan

- `npm run build` belum dapat dijalankan karena dependency tidak berhasil diunduh pada lingkungan pemeriksaan.
- Koneksi langsung ke Supabase pemilik project tidak tersedia dari lingkungan ini.
- Tampilan browser desktop/tablet/mobile perlu diuji di komputer pemilik project.
- Migration tambahan perlu dijalankan di Supabase sebelum data dashboard muncul.

## Roadmap Jasa Desain

| Tahap | Cakupan | Status |
|---|---|---|
| 1 | Dashboard konsumen umum, katalog, kalender umum, aktivitas publik | Implementasi selesai; validasi lokal menunggu |
| 2 | Pemesanan, data klien, brief dinamis, konfirmasi WhatsApp | Berikutnya |
| 3 | Workspace admin, penugasan desainer, pengaturan, invoice DP | Menunggu Tahap 2 |
| 4 | Workspace desainer dan pengerjaan proyek | Menunggu Tahap 3 |
| 5 | Portal privat konsumen, tracking, revisi, invoice pelunasan, file final | Menunggu Tahap 4 |
| 6 | Audit keamanan, integrasi, responsivitas, dan uji end-to-end | Menunggu Tahap 5 |

## Standar UI yang digunakan

Mengikuti dokumen `Standar UI kikicreator.pdf`:
- Container konten maksimum sekitar 1200–1280 px.
- Latar putih, permukaan putih, border tipis, shadow subtle.
- Hierarki visual jelas dan teks ringkas.
- Spacing mengikuti skala berbasis 4 px.
- Grid responsif; tidak boleh ada horizontal overflow.
- Tombol dan elemen interaktif memiliki hover/focus/disabled yang jelas.
- Ukuran target sentuh mobile minimal sekitar 44 px.
- Warna status tidak hanya mengandalkan warna, tetapi disertai label.

Palet identitas Jasa Desain tetap:
- Hijau utama: `#17B522`
- Hijau gelap: `#005E06`
- Background: `#FFFFFF`
