# Kiki Kreator — Mode Pengujian Tetap

Patch setelah Admin Satu Pintu V3 **dan** paket Mode Pengujian sebelumnya sudah terpasang. Isi ZIP hanya file yang berubah/baru relatif terhadap Mode Pengujian sebelumnya.

## Cara memasang

1. Backup folder src project. Pakai database Supabase yang sama dengan Admin Satu Pintu V3.
2. Buka Supabase → SQL Editor → New query. Buka file `supabase/sql/set_fixed_design_preview.sql` dari ZIP ini, salin seluruh isinya, lalu Run sekali. Hasilnya satu baris admin utama dan nama desainer Kiki. Jangan menjalankan ulang SQL V1/V2/V3.
3. Pastikan kolom nama_desainer menunjuk Kiki. SQL memakai akun utama raidatultiski@gmail.com (akun yang diset pada V3) dan mencari profil dengan nama persis Kiki, tanpa memperhatikan kapital/spasi tepi. Jika nama tidak ditemukan atau lebih dari satu, SQL akan gagal dan membatalkan perubahan. Jangan mengganti nama akun lain untuk memaksa SQL berhasil; kirim hasil pemeriksaan profil ke pengembang. SQL yang sudah berhasil aman diulang dan tidak mengganti pilihan yang tersimpan.
4. Salin/merge folder app dan lib ke src project (timpa file yang sama, jangan hapus isi folder lama). Folder tests opsional sebagai bahan uji; folder supabase berisi SQL.
5. Restart server development (Ctrl+C, npm run dev). Buka /jasa-desain/admin memakai akun utama.
6. Klik badge role. Hanya Admin Jasa Desain, Desainer · Kiki, serta Portal Klien · Proyek dummy yang tersedia. Tidak ada pencarian atau daftar orang lain.

## Perilaku pengujian

- Desainer Kiki: workspace, kalender, proyek yang ditugaskan, brief, revisi, pengiriman, dan pendapatan asli profil Kiki. ID profil diikat sekali di SQL, bukan dipilih dari URL atau dicari ulang sewaktu membuka dropdown. Tidak ada login sebagai desainer lain.
- Portal Klien: satu proyek sintetis yang hidup di kode. Pilih tahap Uang muka, Review desain, Pelunasan, atau Selesai untuk melihat tampilan berdasarkan keadaan simulasi. Pilihan tahap tidak menulis ke database. Tersedia invoice contoh dan file preview PDF contoh. Uang muka dan nominal hanyalah simulasi.
- Kedua tampilan adalah mode lihat/pengujian UI. Upload, persetujuan transaksi, penarikan uang, pengiriman testimoni, dan mutasi asli dinonaktifkan. Tahap simulasi menggantikan perubahan status nyata.
- Klik Kembali ke admin atau dropdown untuk berpindah tanpa logout. URL lama dengan UUID target nyata ditolak. Data/site asli tidak menggunakan fixture.
- SQL hanya menambahkan satu tabel konfigurasi tertutup, satu baris pemetaan, dan RPC baca yang memeriksa sesi admin V3. Tidak mengubah role, akun, password, status desainer, pesanan, invoice, pembayaran, fee, penarikan, atau proyek lain. Tidak ada pelanggan/proyek dummy yang disisipkan dalam database.
- Jika profil Kiki dihapus melalui fitur normal, pemetaan ikut terhapus tanpa menghalangi penghapusan profil; menjalankan SQL lagi hanya diperlukan jika ingin menetapkan ulang profil yang valid.

## Checklist sebelum deploy

- Pastikan kedua dashboard admin tetap bisa dibuka.
- Pastikan 3 pilihan langsung muncul, lalu buka Kiki. Cek kalender, brief, pengiriman, revisi dan pendapatan sesuai akun asli. Pastikan admin bisa kembali dan status desainer tidak berubah.
- Buka dummy dan uji keempat tahap, navigasi menu, invoice, file contoh dan halaman testimoni. Jangan transfer uang nyata.
- Pastikan jumlah proyek, pendapatan, dan invoice admin tidak bertambah akibat simulasi.
- Pastikan URL preview UUID versi lama ditolak serta akun biasa tidak dapat membuka preview.
- Uji desainer asli dan portal klien asli secara terpisah, lalu jalankan npm run build pada project lengkap.

## Hasil pemeriksaan lokal

33 tes Node lulus (24 tes lama + 9 tes preview). File TypeScript non-JSX yang berubah/baru juga lulus pengecekan sintaks. Source yang tersedia hanya folder src; tidak ada package.json/dependensi lengkap Next.js maupun koneksi ke database produksi. SQL belum dieksekusi di Supabase dan build penuh/UI perlu diuji di project lokal.
