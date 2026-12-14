# Pembaruan Operasional Jasa Desain

## Migration

Jalankan file berikut setelah seluruh migration dasar Jasa Desain yang sudah ada:

`supabase/migrations/20261210_jasa_desain_finance_team_workflow.sql`

Migration ini menambahkan:
- Persentase pembagian hasil pengelola dan desainer.
- Hari kerja dan pengaturan penerimaan pesanan.
- Email dan status undangan pada profil tim.
- Ledger fee desainer dan pengajuan penarikan.
- RPC verifikasi invoice, penarikan desainer, dan kalender hari libur.

Migration bersifat tambahan. Jangan menghapus atau mengganti migration Jasa Desain yang sudah digunakan.

## Undangan desainer

1. Admin memasukkan nama, email, spesialisasi, dan kapasitas.
2. Server mengirim undangan melalui Supabase Auth.
3. Desainer membuka tautan email.
4. Desainer membuat password pada halaman aktivasi.
5. Sistem mengaktifkan role `designer` khusus Jasa Desain.

Pastikan URL callback berikut diizinkan pada Supabase Authentication > URL Configuration:

- `http://localhost:3000/jasa-desain/auth/callback`
- `https://DOMAIN-PRODUKSI/jasa-desain/auth/callback`

Atur `NEXT_PUBLIC_SITE_URL` pada environment produksi ke origin website, misalnya `https://domain-anda.com`. Jangan memasukkan path callback pada nilai environment tersebut.

Supabase SMTP/email delivery harus sudah aktif agar undangan dapat dikirim.

## Pembagian hasil dan penarikan

Nilai awal:
- Pengelola: 30%.
- Desainer: 70%.

Pembagian dicatat saat pembayaran invoice berhasil diverifikasi, berdasarkan nominal invoice yang dibayar. Biaya transaksi bank tidak dipotong terpisah karena belum ada kolom pencatatan biaya tersebut; bagian 30% pengelola menjadi alokasi operasional. Persentase proyek dikunci berdasarkan pengaturan saat pembayaran terverifikasi pertama; DP dan pelunasan proyek yang sama memakai pembagian yang sama. Riwayat persentase dan nominal disimpan pada ledger sehingga perubahan pengaturan tidak mengubah transaksi lama atau pembayaran lanjutan proyek tersebut.

Fee desainer ditahan sampai proyek selesai dan seluruh invoice proyek lunas. Setelah tersedia, desainer dapat mengajukan penarikan minimum Rp10.000. Admin menyetujui atau menolak permintaan, kemudian menandai penarikan sebagai sudah dibayarkan setelah transfer dilakukan.

Sistem saat ini menggunakan satu desainer utama untuk setiap proyek, sesuai kolom `assigned_designer_id` yang sudah ada. Pembagian fee ke beberapa desainer dalam satu proyek memerlukan fitur alokasi khusus dan belum termasuk perubahan ini.

## Pembayaran konsumen

Metode pembayaran aktif dibaca dari tabel `payment_methods` Kelas Desain. Data tersebut hanya ditampilkan di portal Jasa Desain; perubahan rekening dan QRIS tetap dilakukan melalui pengaturan pembayaran utama.

Setelah DP diverifikasi, portal menampilkan sisa pelunasan. Invoice pelunasan diterbitkan setelah preview disetujui. File final baru dapat diunggah setelah seluruh invoice proyek berstatus lunas.

## Kalender

Hari kerja awal: Senin–Jumat. Sabtu dan Minggu otomatis ditandai libur. Admin dapat membuka tanggal tertentu dengan menambahkan kapasitas khusus pada kalender.

Rentang kalender publik awal: 60 hari. Penerimaan pesanan dapat ditutup sementara melalui Pengaturan.

## Pembaruan UI dan diagnosis undangan

Jalankan migration tambahan berikut setelah migration `20261210_jasa_desain_finance_team_workflow.sql`:

`supabase/migrations/20261210133000_jasa_desain_ui_invitation_retry.sql`

Migration ini menyimpan pesan penyebab undangan gagal dan memastikan direktori publik hanya menampilkan desainer yang sudah menyelesaikan aktivasi.

Alur undangan sekarang mendukung:
- Menggunakan kembali profil yang berstatus gagal atau belum diundang, sehingga email yang sama tidak membuat baris tim duplikat.
- Menghubungkan email yang sudah memiliki akun Supabase sebagai akun desainer Jasa Desain tanpa mengubah role Kelas Desain.
- Jika pengiriman email otomatis gagal tetapi Supabase dapat membuat action link, admin menerima tautan aktivasi manual untuk disalin dan dikirim secara pribadi.
- Admin dapat mencoba ulang atau mengirim ulang undangan dari daftar tim.
- Penyebab kegagalan ditampilkan di bawah profil desainer.

`SUPABASE_SERVICE_ROLE_KEY` atau `SUPABASE_SECRET_KEY` tetap wajib tersedia di environment server. Jangan pernah memasukkan kunci ini ke variabel `NEXT_PUBLIC_*` atau ke kode browser. Jika kedua variabel tidak tersedia, server tidak dapat membuat atau menghubungkan akun melalui Supabase Admin API.

## Pembaruan tampilan

UI Jasa Desain memakai latar netral terang, kartu statistik, bagan tren, komposisi status, diagram pembagian fee, dan sidebar desktop yang dapat diciutkan. Warna hijau merek dipertahankan. Perubahan tampilan dibatasi pada route `/jasa-desain`; halaman Kelas Desain tidak diubah.

Filter periode tersedia pada Dashboard, Permintaan Pesanan, Analisis, dan Pendapatan. Antrean verifikasi invoice serta proyek aktif tetap dapat diakses tanpa disembunyikan oleh filter periode, agar pekerjaan operasional tidak terlewat.

QRIS pada portal proyek menerima URL penuh atau path objek dari bucket Storage publik `payment-methods`. Rekening, nama pemilik, instruksi, dan metode aktif tetap bersumber dari tabel `payment_methods` yang juga dipakai halaman pembayaran Kelas Desain.
