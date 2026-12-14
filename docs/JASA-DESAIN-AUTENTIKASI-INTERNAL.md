# Kiki Kreator — Autentikasi Internal Jasa Desain

## Tujuan

Jasa Desain dan Kelas Desain berada pada satu website, tetapi memiliki batas akses yang berbeda. Jasa Desain tidak lagi membaca tabel `user_roles`, tidak lagi mengarahkan pengguna internal ke `/login`, dan tidak lagi menggunakan fungsi `is_platform_admin()` milik Kelas Desain untuk melindungi tabel Jasa Desain.

## Perubahan teknis

- Login internal Jasa Desain: `/jasa-desain/login`.
- Sesi browser Jasa Desain memakai cookie `kiki_design_auth`, terpisah dari cookie sesi Kelas Desain.
- Registri hak akses Jasa Desain memakai tabel `public.jasa_design_staff`.
- Role yang diizinkan: `admin` dan `designer`.
- Admin hanya dapat membuka `/jasa-desain/admin/*`.
- Desainer hanya dapat membuka `/jasa-desain/desainer/*`.
- Pemeriksaan role dilakukan di proxy, halaman server, server actions, dan RLS Supabase.
- Halaman login tidak ditampilkan dalam navigasi konsumen umum.
- Tombol Instal Aplikasi dihapus dari antarmuka global. Registrasi service worker tetap dipertahankan.

## Catatan penyimpanan akun

Kedua area tetap menggunakan layanan Supabase Auth pada project Supabase yang sama karena website masih menggunakan satu project database. Namun, sesi browser, pintu login, tabel role, pemeriksaan akses, dan kebijakan RLS Jasa Desain dipisahkan. Akun yang boleh masuk ke Jasa Desain harus memiliki baris aktif di `jasa_design_staff`. Memiliki akun atau role admin Kelas Desain saja tidak memberikan akses ke Jasa Desain.

Untuk isolasi penuh, buat user Auth khusus Jasa Desain dengan email internal yang berbeda dari akun Kelas Desain. Jangan memakai user ID yang sama untuk dua area, karena tindakan logout global dari sistem Kelas Desain dapat mencabut sesi Supabase lain milik user yang sama. Jangan membuat sistem penyimpanan password buatan sendiri.

## Langkah instalasi

1. Backup project lokal.
2. Ekstrak patch ZIP ke root project `creative-platform`, pilih merge/replace. Patch hanya memuat file yang berubah atau baru.
3. Buka Supabase → SQL Editor → New Query.
4. Jalankan file `supabase/migrations/20261210_jasa_desain_isolated_auth.sql` satu kali.
5. Buka Supabase → Authentication → Users → Add user. Buat akun admin internal. Aktifkan/konfirmasi email sesuai pengaturan Auth project.
6. Salin UUID user tersebut.
7. Jalankan SQL berikut dengan mengganti UUID dan nama admin:

```sql
insert into public.jasa_design_staff (user_id, role, display_name, is_active)
values ('GANTI_DENGAN_UUID_AUTH_USER', 'admin', 'Admin Jasa Desain', true)
on conflict (user_id) do update
set role = 'admin',
    display_name = excluded.display_name,
    is_active = true,
    updated_at = now();
```

8. Jalankan aplikasi dengan `npm run dev`.
9. Buka `http://localhost:3000/jasa-desain/login` dan masuk memakai akun admin yang baru dibuat.
10. Dashboard admin diarahkan ke `/jasa-desain/admin/pesanan`. Pengaturan katalog ada di `/jasa-desain/admin/katalog`.

## Menambahkan akun desainer

1. Buat user baru melalui Supabase → Authentication → Users → Add user.
2. Salin UUID user.
3. Masuk sebagai admin Jasa Desain.
4. Buka menu Tim Desainer, isi UUID akun tersebut, nama, spesialisasi, kapasitas, dan status.
5. Simpan. Sistem menghubungkan akun ke `design_team_members` dan mendaftarkan role `designer` pada `jasa_design_staff`.

Akun yang sudah ada pada Kelas Desain tidak otomatis mendapat role Jasa Desain. Admin harus menghubungkan akun secara eksplisit.

## URL

- Login internal: `/jasa-desain/login`
- Dashboard admin: `/jasa-desain/admin`
- Permintaan pesanan: `/jasa-desain/admin/pesanan`
- Pengaturan katalog dan harga: `/jasa-desain/admin/katalog`
- Dashboard desainer: `/jasa-desain/desainer`

## Uji akses wajib

- Tanpa sesi Jasa Desain, buka `/jasa-desain/admin/katalog`: harus diarahkan ke `/jasa-desain/login`, bukan `/login`.
- Login memakai akun Kelas Desain yang tidak terdaftar di `jasa_design_staff`: harus ditolak.
- Login memakai role `designer`, lalu buka `/jasa-desain/admin/katalog`: harus ditolak.
- Login memakai role `admin`, lalu buka `/jasa-desain/admin/katalog`: harus berhasil.
- Logout Jasa Desain tidak boleh menghapus sesi Kelas Desain.
- Login Kelas Desain tidak boleh otomatis membuka dashboard Jasa Desain.
- Halaman publik Jasa Desain dan Kelas Desain harus tetap berjalan.
