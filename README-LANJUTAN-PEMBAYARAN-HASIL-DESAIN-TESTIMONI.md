# Kiki Kreator Jasa Desain — Perbaikan Pembayaran, Hasil Desain, dan Testimoni

## Perubahan pada source

1. Memperkuat endpoint unggah bukti pembayaran: validasi sesi/invoice/metode, pencatatan diagnostik database di mode development, pembersihan file Storage jika update invoice gagal, dan pesan kegagalan yang lebih jelas.
2. Menambahkan migration sinkronisasi kolom invoice (`payment_method`, `payment_reference`, `proof_path`, `verified_by`, `verified_at`, `updated_at`) dan memastikan jenis invoice `full` serta status `proof_submitted` dapat dipakai tanpa menghapus nilai status/jenis invoice lama yang sudah ada.
3. Menambahkan menu Admin **Hasil Desain**. Admin dapat melihat preview dan file final dari penyimpanan privat melalui signed URL sementara.
4. Menegaskan alur upload: desainer mengunggah dari **Dashboard Desainer → Pengiriman Desain**. Admin memeriksa di **Admin → Hasil Desain**. Klien melihat preview/final yang diizinkan di **Portal Klien → File desain**.
5. Memperbaiki daftar kerja desainer: pesanan yang menunggu DP sekarang terlihat dalam keadaan terkunci; revisi yang menunggu persetujuan/ pembayaran ditampilkan pada menu revisi; proyek menunggu pelunasan ikut muncul di menu pengiriman dengan status terkunci.
6. Menamai menu klien **Testimoni** dan menampilkan seluruh testimoni yang telah diterbitkan admin (hingga 1.000 entri terbaru) pada halaman publik.

## Urutan pemasangan

1. Cadangkan source code dan database Supabase terlebih dahulu.
2. Ekstrak ZIP ini ke root proyek dan izinkan file dengan nama sama diganti. Jangan menyalin `.env.local` dari komputer lain; pertahankan file environment lokal milik sendiri.
3. Buka Supabase Dashboard → SQL Editor.
4. Jalankan `supabase/migrations/20261211100000_jasa_design_payment_proof_schema_sync.sql` satu kali. Migration ini idempotent, tetapi tetap simpan backup database sebelum menjalankannya.
5. Jika migration testimoni `supabase/migrations/20261210200000_jasa_design_testimonials.sql` belum pernah dijalankan, jalankan juga. Jika sudah pernah, tidak perlu dijalankan ulang.
6. Pastikan migration metode pembayaran Jasa Desain `src/supabase/migrations/20261210120000_create_design_payment_methods.sql` sudah pernah diterapkan. Ini terpisah dari tabel metode pembayaran Kelas Desain.
7. Jalankan `npm ci`, kemudian `npm run lint` dan `npm run build`.
8. Jalankan `npm run dev` dan lakukan pengujian dari akun klien, admin, dan desainer.

## Skenario uji

### Pembayaran

1. Masuk ke portal klien dan buka Pembayaran.
2. Pilih metode pembayaran, pilih bukti JPG/PNG/WEBP/PDF, lalu kirim.
3. Portal harus menampilkan status **Menunggu verifikasi**, bukan pesan gagal.
4. Admin membuka **Verifikasi Pembayaran** dan dapat melihat bukti pembayaran.
5. Admin memverifikasi atau menolak bukti. Status invoice dan riwayat proyek harus ikut berubah.

### Preview dan file final

1. Admin menetapkan desainer pada pesanan.
2. Setelah pembayaran awal terverifikasi, proyek tampil pada Workspace Desainer.
3. Desainer membuka **Pengiriman Desain** dan mengunggah preview.
4. Admin membuka **Hasil Desain** untuk memeriksa file yang diunggah.
5. Klien membuka **File desain** dan melihat preview yang dibagikan.
6. Setelah klien menyetujui preview, admin menerbitkan invoice pelunasan jika masih ada sisa tagihan.
7. Setelah seluruh pembayaran terverifikasi, desainer mengunggah file final. Klien dapat mengunduhnya dari **File desain**.

### Testimoni

1. Menu **Testimoni** baru muncul pada portal klien setelah proyek berstatus selesai.
2. Klien mengirim rating 1–5 dan ulasan minimal 20 karakter.
3. Testimoni masuk ke **Admin → Rating & testimoni** dengan status menunggu moderasi.
4. Setelah admin menerbitkan testimoni, ulasan tampil di bagian **Apa kata klien kami** pada halaman publik Jasa Desain.

## Batas verifikasi

Source telah diperiksa secara sintaksis untuk 221 file TypeScript/TSX tanpa kesalahan parser. Build Next.js dan pengujian live Supabase belum dapat dijalankan dalam lingkungan penyusunan ZIP ini. Karena itu, jangan langsung deploy ke produksi sebelum `npm ci`, `npm run lint`, `npm run build`, migration, dan seluruh skenario uji di atas berhasil pada lingkungan lokal/staging.
