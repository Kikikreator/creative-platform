# Kiki Kreator Jasa Desain — Patch Privasi Desainer, Kalender, Pendapatan, dan Testimoni

Patch ini merupakan **patch lanjutan**, bukan full source. Terapkan di atas source Jasa Desain yang sudah menggunakan patch Admin–Desainer–Testimoni sebelumnya.

## Isi perbaikan

### Akun Desainer
- Query data desainer tidak lagi mengambil nomor WhatsApp, email pelanggan, nama usaha, kode proyek, atau informasi invoice.
- Brief dan PDF hanya menampilkan nama lengkap pelanggan sebagai identitas klien; konten lainnya berfokus pada spesifikasi desain.
- PDF disusun ulang dengan header, jarak, bagian, pembungkusan teks, dan pergantian halaman yang lebih konsisten.
- Kalender hanya menampilkan nama klien di kotak tanggal. Rincian tanggal menampilkan nama klien, jenis desain, dan tombol **Lihat brief** yang membuka tugas terkait.
- Menu Menunggu Revisi dan Pengiriman Desain menggunakan ikon `ClipboardList` yang diimpor dengan benar.
- Pendapatan desainer memakai tab **Rincian Pendapatan Proyek** dan **Riwayat Penarikan**. Pengajuan penarikan dibuka melalui popup dan hanya menerima rekening bank; e-wallet ditolak pada validasi server.

### Akun Admin
- Pendapatan memakai tab **Pengajuan Penarikan Desainer** dan **Rincian Pembagian Fee**.
- Rating & Testimoni memiliki tombol untuk membuka popup input manual berisi nama pelanggan, daerah, jenis desain, rating, isi ulasan, sumber ulasan, dan konfirmasi persetujuan publikasi.
- Testimoni manual yang sudah dikonfirmasi admin langsung dipublikasikan. Testimoni yang dikirim pelanggan melalui portal tetap masuk antrean moderasi.
- Menu Proyek Aktif memiliki kontrol untuk menampilkan atau menyembunyikan proyek pada kalender publik. Admin hanya boleh mengaktifkannya setelah memperoleh persetujuan pelanggan.
- Kalender kapasitas admin menampilkan grid bulanan. Hari yang tidak termasuk hari operasional diberi warna merah.

### Kalender publik
- Jadwal proyek ditarik dari proyek yang memiliki tanggal mulai, tanggal selesai, dan desainer yang ditugaskan.
- Kotak tanggal menampilkan nama klien yang sudah menyetujui publikasi. Rincian tanggal menampilkan nama klien, jenis desain, dan nama desainer.
- Form pemesanan memiliki persetujuan opsional untuk publikasi jadwal. Tanpa persetujuan, identitas proyek tidak ditampilkan kepada pengunjung.
- Untuk proyek lama, gunakan kontrol **Tampilkan publik** di Admin → Proyek Aktif hanya setelah persetujuan pelanggan diperoleh.
- Nama hari dan tanggal non-operasional berwarna merah di kalender publik dan kalender desainer. Jika Sabtu/Minggu diaktifkan sebagai hari operasional, warnanya mengikuti hari kerja.

## Cara memasang

1. Buat backup source proyek yang sedang digunakan.
2. Ekstrak ZIP ini.
3. Gabungkan folder `src` ke folder `src` proyek dengan mempertahankan struktur folder.
4. Buka Supabase → SQL Editor.
5. Jalankan satu migration baru berikut:
   `supabase/migrations/20261211170000_jasa_design_public_calendar_and_manual_testimonial.sql`
6. Jalankan ulang aplikasi dan uji halaman yang tercantum di bawah.

Jangan mengganti `.env.local`, `package.json`, `package-lock.json`, konfigurasi autentikasi, atau file lain di luar daftar patch.

## Pengujian setelah pemasangan

1. Buat permintaan baru dan pastikan checkbox kalender publik tidak dicentang secara default.
2. Uji proyek lama di Admin → Proyek Aktif. Aktifkan **Tampilkan publik** hanya setelah pelanggan menyetujui publikasi.
3. Buka kalender publik. Pastikan nama klien, jenis desain, dan nama desainer hanya muncul untuk proyek yang diizinkan.
4. Ubah hari operasional. Pastikan Sabtu/Minggu merah ketika tidak dicentang dan tidak merah ketika dicentang pada kalender admin, desainer, dan publik.
5. Buka akun desainer. Pastikan hanya nama lengkap klien yang tampil sebagai identitas; tidak ada nomor WhatsApp, email, kode proyek, atau nomor invoice.
6. Unduh PDF brief dan periksa judul, jarak, isi, serta pergantian halaman.
7. Buka Menunggu Revisi dan Pengiriman Desain untuk memastikan tidak ada lagi `ClipboardList is not defined`.
8. Uji dua tab pendapatan desainer, popup penarikan bank, dan dua tab pendapatan admin.
9. Tambahkan testimoni manual dengan sumber dan persetujuan yang benar. Pastikan ulasan tampil di halaman publik.

## Batas verifikasi

- Pemeriksaan sintaks TypeScript/TSX berhasil untuk 23 file.
- Build Next.js penuh dan uji integrasi Supabase belum dapat dijalankan di lingkungan penyusunan patch ini karena dependensi proyek (`node_modules`) tidak tersedia.
- Migration harus dijalankan sebelum kode yang membaca kolom baru digunakan.

**Catatan:** Patch ini tidak mengubah alur invoice DP/penuh maupun verifikasi pembayaran klien.
