# Kiki Kreator – Redesign Portal Klien Jasa Desain

## Ringkasan perubahan

Portal konsumen dipisahkan dari workspace pemesanan publik dan sekarang memiliki navigasi privat dengan halaman:

- Ringkasan proyek (`/jasa-desain/proyek`)
- Pembayaran (`/jasa-desain/proyek/pembayaran`)
- Jadwal & progres (`/jasa-desain/proyek/jadwal`)
- Revisi desain (`/jasa-desain/proyek/revisi`)
- File desain (`/jasa-desain/proyek/file`)

Halaman admin pesanan juga menyediakan tombol WhatsApp berisi kode proyek dan tautan portal, sehingga admin dapat mengirim akses tanpa mengetik ulang. Workspace desainer hanya menampilkan proyek setelah pembayaran awal (DP atau penuh) terverifikasi.

Semua halaman tetap dilindungi cookie sesi proyek. Layout server memvalidasi token terhadap `design_project_access_sessions` sebelum memuat data proyek terkait.

## Alur pembayaran

Alur pembayaran Jasa Desain mengikuti pola pembayaran Kiki Creator Class:

1. Klien masuk ke portal setelah admin menyetujui permintaan dan menerbitkan invoice awal. Portal dapat dibuka sebelum pembayaran dilakukan.
2. Sebelum mengirim bukti, klien memilih DP sesuai persentase pengaturan atau pembayaran penuh 100% (jika diizinkan admin). Pilihan memperbarui nominal dan jenis invoice yang sama; invoice PDF harus diunduh ulang setelah pilihan ditetapkan.
3. Klien memilih salah satu metode pembayaran aktif dari tabel `payment_methods`.
4. Detail rekening, nama pemilik rekening, QR pembayaran, dan instruksi ditampilkan.
5. Klien mengunggah bukti pembayaran JPG, PNG, WEBP, atau PDF (maksimal 10 MB).
6. Server memvalidasi sesi proyek, invoice, metode pembayaran aktif, dan file.
7. Bukti disimpan pada bucket privat `design-project-private`; status invoice menjadi `proof_submitted`, dan nama metode pembayaran disimpan pada kolom `design_invoices.payment_method`.
8. Portal menampilkan status menunggu verifikasi, timeline pembayaran, dan tombol konfirmasi admin melalui WhatsApp dengan detail proyek/invoice yang sudah disiapkan.
9. Admin memeriksa bukti melalui menu Verifikasi Pembayaran. Metode pembayaran yang dipilih ikut ditampilkan. Proses persetujuan/penolakan menggunakan RPC `verify_design_invoice` yang diperluas untuk invoice DP, pembayaran penuh, dan pelunasan.

Pembagian fee desainer tetap menggunakan persentase pengelola/desainer yang telah disimpan pada pengaturan. Pembayaran DP dan pelunasan dicatat per transaksi; pembayaran penuh dicatat sebagai satu transaksi awal. Proyek yang sudah membayar penuh tidak dibuatkan invoice pelunasan kedua setelah preview disetujui. Revisi tambahan tetap mengunci pengerjaan sampai invoice revisinya terverifikasi.

## Database

Tambahan pilihan DP/pembayaran penuh memerlukan migration `supabase/migrations/20261210195000_jasa_design_full_payment_option.sql`. Migration ini menambahkan pengaturan `allow_full_payment`, menyimpan `payment_plan`, mengizinkan tipe invoice `full`, dan memperbarui fungsi verifikasi pembayaran. Jalankan satu kali pada project Supabase yang digunakan aplikasi.

File `supabase/migrations/20261210183000_fix_jasa_design_portal_session_permissions.sql` tetap disertakan untuk perbaikan akses sesi portal sebelumnya. Jalankan hanya jika belum pernah diterapkan. Jika sudah dijalankan, jangan jalankan ulang.

## Pemasangan

1. Backup folder project dan database Supabase.
2. Ekstrak ZIP full source, lalu salin isi folder `creative-platform` ke folder project lokal. Jika menggunakan ZIP patch, salin file sesuai struktur foldernya.
3. Pertahankan `.env.local` milik project lokal. Jangan menggantinya dengan file environment dari sumber lain.
4. Pastikan environment server tetap memiliki `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` atau `SUPABASE_SECRET_KEY`. Service-role key tidak boleh memakai awalan `NEXT_PUBLIC_`.
5. Jalankan:

   ```bash
   npm install
   npm run build
   npm run dev
   ```

6. Masuk ke `/jasa-desain/lacak` dengan kode proyek dan nomor WhatsApp terdaftar.
7. Uji setiap menu portal klien. Pada menu Pembayaran, ganti pilihan DP ke pembayaran penuh dan kembali ke DP. Pastikan nominal invoice dan PDF berubah sesuai pilihan.
8. Pilih metode pembayaran, uji salin rekening/QR, unggah bukti uji, lalu periksa status menunggu verifikasi dan tombol WhatsApp. Pastikan pilihan pembayaran terkunci setelah bukti dikirim.
9. Masuk sebagai admin ke menu Jasa Desain → Verifikasi Pembayaran. Pastikan invoice DP maupun pembayaran penuh tampil bersama metode pembayaran dan bukti transfer. Uji persetujuan atau penolakan.
10. Uji alur DP: setelah verifikasi, proyek masuk ke desainer; setelah preview disetujui, admin menerbitkan invoice pelunasan. Uji alur penuh: setelah verifikasi, proyek masuk ke desainer; setelah preview disetujui, proyek langsung menunggu file final tanpa invoice pelunasan.

## Catatan pengujian

Pemeriksaan statis pada file yang diubah: transpile/syntax TypeScript berhasil, seluruh import lokal ditemukan, dan seluruh nama class CSS yang dipakai komponen tersedia. Build Next.js penuh belum dijalankan dalam lingkungan penyusunan ZIP karena `node_modules` tidak disertakan.
