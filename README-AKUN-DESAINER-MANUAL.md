# Kiki Creator – Akun Desainer Manual

## Perubahan

- Admin membuat akun desainer langsung dari menu **Jasa Desain → Tim Desainer**.
- Form meminta nama, username, password awal, email pemulihan, spesialisasi, bio, kapasitas proyek, dan status tampil/aktif.
- Tidak ada pengiriman undangan email atau tautan aktivasi.
- Role dibuat otomatis sebagai `designer` pada tabel `jasa_design_staff`.
- Akun Supabase Auth dibuat dan dikonfirmasi oleh server. Password tidak disimpan di tabel aplikasi.
- Login Jasa Desain menerima username atau email dan password. Email lama admin tetap dapat digunakan.
- Email disimpan sebagai alamat pemulihan/kontak dan menjadi email autentikasi internal Supabase.
- Kelas Desain dan sistem role utamanya tidak diubah.

## Migration wajib

Jalankan file berikut di **Supabase Dashboard → SQL Editor** pada project yang digunakan website:

`supabase/migrations/20261210170000_jasa_design_manual_designer_accounts.sql`

Migration menambahkan `username` dan `recovery_email` pada `jasa_design_staff`, membuat indeks unik username, serta mengisi username awal untuk akun Jasa Desain yang sudah ada. Migration tidak menghapus data dan tidak menonaktifkan RLS.

## Konfigurasi server

Pastikan environment server Vercel/local memiliki:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` atau `SUPABASE_SECRET_KEY`

Service-role key hanya boleh berada di environment server. Jangan menambahkan awalan `NEXT_PUBLIC_` pada key tersebut.

## Cara uji

1. Jalankan migration di Supabase SQL Editor.
2. Deploy/restart aplikasi agar route login dan server action terbaru aktif.
3. Masuk sebagai Admin Jasa Desain.
4. Buka menu **Tim Desainer**.
5. Buat satu akun uji dengan email yang belum terpakai pada Supabase Auth, username unik, dan password minimal 8 karakter.
6. Pastikan pesan berhasil muncul dan daftar menampilkan username serta email pemulihan.
7. Logout dari Admin Jasa Desain.
8. Buka `/jasa-desain/login`, lalu masuk menggunakan username dan password akun uji.
9. Pastikan akun diarahkan ke `/jasa-desain/desainer` dan hanya melihat ruang kerja desainer.
10. Uji login Admin dengan email lama untuk memastikan kompatibilitas tetap berjalan.

## Catatan pemulihan

Email disimpan pada `jasa_design_staff.recovery_email` dan `design_team_members.email`. Pengiriman email otomatis tidak digunakan pada proses pembuatan akun. Jika desainer lupa password, admin perlu melakukan reset melalui pengelolaan akun Supabase/Auth sampai fitur reset password internal disediakan.
