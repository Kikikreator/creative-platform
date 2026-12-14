# Patch Kiki Kreator – Jasa Desain (11 Desember 2026)

Patch ini hanya berisi file yang berkaitan dengan permintaan penyempurnaan dashboard Admin, workspace Desainer, dan testimoni. File Kelas Desain, modul Garment Padang, konfigurasi environment, dan source lain yang tidak terkait tidak disertakan.

## Cara menerapkan

1. Backup folder proyek yang sedang digunakan.
2. Ekstrak ZIP patch.
3. Salin isi folder `src/` ke folder `src/` proyek dengan mempertahankan struktur direktori. Jika diminta, pilih gabungkan/replace untuk file yang sama.
4. Salin file migration dari folder `supabase/migrations/` ke folder migration proyek.
5. Jalankan migration `20261211150000_jasa_design_admin_testimonial_entry.sql` di Supabase SQL Editor.
6. Restart server lokal.

Perintah pemeriksaan:

```bash
npm run lint
npm run build
npm run dev
```

Jangan mengganti `.env.local`, konfigurasi Supabase, `package.json`, atau `package-lock.json` dengan file dari patch ini. Tidak ada dependensi baru yang ditambahkan.

## Perubahan di dalam patch

- Aktivitas terbaru admin: menyaring riwayat pergantian DP/pembayaran penuh yang berulang dan menampilkan satu status terkini per proyek.
- Kartu permintaan yang sudah menjadi proyek: ringkasan proyek dirapikan dan teks instruksi yang berulang dihilangkan.
- Badge merah pada menu admin: Permintaan Pesanan, Pengawasan Revisi, Verifikasi Pembayaran, dan Rating & Testimoni. Angka diperbarui saat halaman fokus dan setiap 30 detik.
- Workspace desainer: kalender dipisahkan dari Tugas Saya; halaman khusus Menunggu Revisi dan Pengiriman Desain dibuat.
- Brief desainer: kartu ringkas membuka modal berisi data klien, informasi proyek, brief lengkap, catatan revisi, dan tombol unduh PDF.
- Kalender desainer: menampilkan nama klien serta ringkasan brief pada tanggal proyek; agenda tanggal terpilih menampilkan detail.
- Testimoni admin: admin dapat mencatat ulasan pelanggan lama yang asli, terhubung ke proyek selesai, memiliki catatan sumber, dan persetujuan publikasi. Semua ulasan tetap masuk antrean moderasi.
- Testimoni portal klien: persetujuan publikasi diminta sebelum ulasan dikirim.
- Privasi testimoni: metadata internal seperti sumber, catatan bukti, dan waktu persetujuan tidak diberi akses baca kepada role publik.

## Catatan testimoni manual

Testimoni manual harus merupakan pernyataan asli pelanggan. Pilih proyek selesai yang sesuai, masukkan teks sesuai ulasan asli, catat sumber internal, dan konfirmasi persetujuan pelanggan. Testimoni manual tidak langsung tampil di halaman umum; admin tetap harus menekan Terbitkan.

## Bagian yang tidak diubah

Alur unggah bukti pembayaran dan verifikasi pembayaran yang sudah berhasil pada portal klien tidak disentuh oleh patch ini.
