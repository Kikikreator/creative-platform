# Kiki Kreator – Jasa Desain: Perbaikan Portal Konsumen

Paket ini melanjutkan source Jasa Desain yang sebelumnya sudah memiliki autentikasi terpisah, portal privat klien, pengelolaan invoice, unggah file desain, dan sistem testimoni.

## Perubahan

1. **Hak akses unggah bukti pembayaran**
   - Menambahkan migration `20261211120000_jasa_design_invoice_service_role_update.sql`.
   - Migration memberi hak `UPDATE` pada `public.design_invoices` hanya kepada `service_role` yang dipakai server API.
   - Tidak mengubah RLS dan tidak menambah hak UPDATE untuk `anon`.
   - Setelah migration dijalankan, API dapat mengubah invoice dari `unpaid`/`rejected` menjadi `proof_submitted` setelah bukti tersimpan.

2. **Aktivitas proyek sebagai tahapan kerja**
   - Mengganti daftar event mentah dengan milestone proyek yang tetap.
   - Hanya skema pembayaran yang benar-benar dipilih (DP atau penuh) yang ditampilkan.
   - Riwayat bolak-balik pilihan DP/penuh tidak lagi memenuhi timeline.
   - Tahap aktif diberi penanda khusus; tahap selesai dan tahap berikutnya dibedakan.
   - Nama desainer yang ditugaskan ditampilkan pada tahap pengerjaan.
   - Timeline mencakup preview, pemeriksaan/revisi, pelunasan bila memakai DP, file final, proyek selesai, dan testimoni.

3. **Jadwal portal klien**
   - Menghapus daftar "Urutan pekerjaan" yang menduplikasi aktivitas proyek.
   - Halaman Jadwal & progres hanya menampilkan kalender proyek.

4. **Invoice**
   - Tautan invoice membuka halaman pratinjau terlebih dahulu.
   - Tombol Unduh PDF tersedia pada halaman pratinjau.
   - Endpoint PDF menggunakan `inline` secara default dan `attachment` hanya jika query `download=1`.
   - Rincian tagihan untuk invoice DP/penuh/pelunasan menampilkan ringkasan output pesanan, bukan kalimat pembayaran yang berulang.
   - Bagian Metode Pembayaran dan Catatan dihapus dari PDF.
   - Perubahan berlaku pada invoice konsumen dan invoice yang dibuka admin.

5. **Testimoni publik**
   - Menambahkan menu publik Testimoni di sidebar dan navigasi bawah mobile.
   - Halaman `/jasa-desain/testimoni` menampilkan rating rata-rata, distribusi bintang, jumlah testimoni, dan kumpulan testimoni yang sudah disetujui admin.
   - Beranda memiliki tautan menuju seluruh testimoni.
   - Testimoni yang belum disetujui admin tidak ditampilkan kepada publik.

## Urutan penerapan

1. Backup database dan source sebelum mengganti file.
2. Jalankan SQL migration baru:
   `supabase/migrations/20261211120000_jasa_design_invoice_service_role_update.sql`
3. Terapkan source code dari ZIP.
4. Pertahankan `.env.local` yang sudah ada di komputer pengguna; file environment tidak disertakan dalam ZIP.
5. Jalankan `npm ci`, `npm run lint`, dan `npm run build` pada komputer pengembang.
6. Uji satu pesanan dari upload bukti sampai verifikasi admin, lalu uji preview invoice, timeline, kalender, dan halaman testimoni.

## Catatan verifikasi

- Pemeriksaan sintaks TypeScript/TSX untuk seluruh file yang diubah berhasil menggunakan transpiler TypeScript.
- `npm ci` pada lingkungan pembuatan paket tidak selesai karena proses instalasi dependensi melewati batas waktu. Karena itu `npm run lint` dan `npm run build` belum dapat dinyatakan lulus di lingkungan ini.
- Migration perlu dijalankan pada project Supabase yang benar sebelum pengujian unggah bukti pembayaran. Source code saja tidak dapat mengubah hak akses database produksi.
- Tidak ada file `.env.local` atau service-role key yang dimasukkan ke dalam ZIP.

Seluruh perubahan dibatasi pada modul Kiki Kreator Jasa Desain dan tidak mengubah modul Kelas Desain.
