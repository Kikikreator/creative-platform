# Kiki Kreator — Mode Pengujian Jasa Desain
Patch lanjutan setelah Kiki Admin Satu Pintu V3 berhasil.

## Pasang
1. Backup folder src project dan pastikan revisi Admin Satu Pintu V3 sudah terpasang.
2. Ekstrak ZIP ini. Salin/merge folder app, lib, dan (opsional) tests ke dalam src project. Jangan menghapus folder lama. Timpa file dengan jalur yang sama.
3. Tidak ada SQL baru: jangan jalankan ulang SQL V3. Patch memakai grant admin dan RLS V3 yang sudah aktif.
4. Restart development server (Ctrl+C, npm run dev) dan buka /jasa-desain/admin dengan akun admin utama. Jika menjalankan produksi, lakukan build di project lengkap sebelum deploy.

## Gunakan
- Klik badge Admin Jasa Desain di samping filter periode.
- Pilih Desainer lalu cari nama tim. Profil nonaktif juga dapat dilihat tanpa mengaktifkan role.
- Pilih Portal klien lalu cari nama klien atau kode proyek; satu entri mewakili satu proyek.
- Sidebar, kalender, tugas, detail brief, pengiriman, revisi, fee desainer, status pembayaran, invoice, jadwal, serta preview desain memakai komponen dan data yang sudah ada.
- Di mode pengujian, klik Kembali ke admin atau dropdown untuk berpindah target. Tidak perlu login ulang.
- Di layar kecil gunakan ikon perpindahan dekat menu.

## Keamanan
- Rute pengujian berada di bawah /jasa-desain/admin/preview; guard admin V3 juga diperiksa di server pada pencarian dan setiap loader.
- Pengujian hanya baca. Tidak membuat/mengubah sesi klien/desainer. Tidak mengaktifkan role lama.
- Tombol atau formulir yang mengubah status, mengunggah file/bukti transfer, menyetujui, mengajukan/membatalkan revisi, menarik dana, dan mengirim testimoni tidak dipasang atau dinonaktifkan dalam preview.
- Invoice dapat dipratinjau; file preview yang terlihat untuk klien bisa dibuka selama tautan berlaku (5 menit, muat ulang jika kedaluwarsa).
- Admin biasa tetap dapat melakukan tindakan melalui halaman pengelolaan admin asli.
- Tidak ada perubahan SQL, proxy, autentikasi Kelas Desain, database, ataupun endpoint mutasi yang sudah ada.

## Uji setelah memasang
1. Login sebagai admin utama dan cek kedua dashboard admin tetap terbuka.
2. Dari Jasa Desain, buka dropdown, pilih satu desainer. Cek kalender lintas bulan, brief, tugas, pengiriman, revisi, pendapatan.
3. Pilih proyek klien. Cek ringkasan, invoice, pembayaran, jadwal/progres, desain/revisi, rating (proyek selesai).
4. Buka Kembali ke admin. Pastikan sesi admin tetap aktif.
5. Login sebagai desainer asli dan klien asli secara terpisah; fungsi normal harus tetap berjalan. URL preview tidak boleh terbuka tanpa akses admin.
6. Jalankan npm run build di root project lengkap.

## Verifikasi paket
30 tes Node lulus (24 tes lama dan 6 tes tambahan untuk jalur, batasan tindakan, dan struktur guard).
File TypeScript non-JSX baru/diubah lolos pengecekan sintaks setelah type stripping.
Project yang tersedia hanya folder src, tanpa package.json/dependensi Next.js dan koneksi database produksi. Build penuh dan pengujian UI/Supabase langsung masih perlu dilakukan di project lokal pengguna.
