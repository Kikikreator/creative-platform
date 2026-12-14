# Perbaikan UI Admin Jasa Desain — 11 Desember 2026

Patch ini melanjutkan source Kiki Kreator Jasa Desain dari paket sebelumnya. Perubahan hanya berada pada modul Jasa Desain; modul Kelas Desain dan aplikasi Garment Padang tidak diubah.

## Perubahan

1. **Permintaan pesanan**
   - Detail permintaan tidak lagi membuka accordion yang memanjang di bawah kartu.
   - Detail, brief, referensi, penugasan desainer, dan penerbitan invoice ditampilkan di modal dengan area scroll sendiri.
   - Kartu daftar pesanan tetap ringkas.

2. **Verifikasi pembayaran**
   - Lebar halaman dan posisi judul disamakan dengan halaman Pengawasan Revisi.
   - Ditambahkan tab Verifikasi dan Riwayat.
   - Tab Riwayat membaca invoice dengan status `paid` dan `rejected`, menampilkan tanggal verifikasi, status, catatan admin, metode pembayaran, serta tautan bukti jika masih tersedia.
   - Riwayat memakai data yang sudah tersimpan pada `design_invoices`; tidak membuat tabel audit baru.

3. **Rating & testimoni**
   - Form tambah testimoni berada di modal.
   - Tanggal input dapat dipilih admin dan disimpan pada kolom `submitted_at` menggunakan zona waktu Asia/Jakarta.
   - Testimoni manual memiliki menu tiga titik untuk Edit dan Hapus.
   - Edit dan hapus dibatasi pada baris dengan `source = 'admin_manual'`; testimoni dari portal klien tidak dapat diubah atau dihapus melalui menu ini.
   - Hapus memakai modal konfirmasi buatan aplikasi.

4. **Kapasitas kalender**
   - Kalender menggunakan lebar halaman penuh.
   - Form kapasitas dipindahkan ke modal yang dibuka melalui tombol di sisi kanan judul.
   - Memilih tanggal pada kalender atau daftar tanggal yang sudah diatur akan mengisi nilai kapasitas dan catatan yang tersimpan.
   - Keterangan `Belum diatur` dijelaskan sebagai tanggal yang belum memiliki jumlah slot yang ditetapkan admin.

5. **Pengaturan katalog**
   - Tiga kartu statistik dan tombol Lihat katalog publik dihilangkan.
   - Daftar layanan dan paket memakai lebar halaman penuh.
   - Tambah/Edit layanan dan Tambah/Edit paket menggunakan modal.
   - Fungsi simpan, edit, aktif/nonaktif, serta data paket tetap menggunakan server action yang sudah ada.

6. **Konsistensi layout**
   - Halaman Permintaan Pesanan, Pengawasan Revisi, Verifikasi Pembayaran, Testimoni, Kapasitas Kalender, dan Katalog menggunakan lebar konten workspace admin tanpa pembatas lebar bertingkat yang menyebabkan posisi judul berbeda.

## Database / migration

Tidak ada migration baru yang diperlukan untuk patch ini. Implementasi memakai kolom yang sudah tersedia:

- `design_invoices.status`, `verified_at`, `payment_reference`, `proof_path`, dan `payment_method`.
- `design_testimonials.submitted_at`, `source`, `source_note`, `consent_confirmed_at`, `created_by_admin`, dan `customer_city`.

Pastikan migration Jasa Desain yang sudah ada di source sebelumnya telah diterapkan pada Supabase.

## Pemeriksaan

- Seluruh file TypeScript/TSX yang diubah lolos pemeriksaan parsing/transpilasi TypeScript.
- Pemindaian source Jasa Desain tidak menemukan pemanggilan native `window.alert`, `window.confirm`, atau `window.prompt`. Pemanggilan `confirm({...})` yang tersisa menggunakan modal konfirmasi buatan aplikasi melalui `DesignFeedbackProvider`.
- Build penuh Next.js belum dapat diverifikasi di lingkungan pembuatan paket karena instalasi dependensi (`npm ci`) tidak selesai dalam batas waktu yang tersedia. Jalankan `npm ci` lalu `npm run build` di komputer pengembangan sebelum deploy.
