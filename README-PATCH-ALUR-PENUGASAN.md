# Patch Sinkronisasi Alur Penugasan Jasa Desain

## Isi patch

- `src/app/jasa-desain/desainer/page.tsx`
- `src/app/jasa-desain/desainer/designer-workspace.tsx`
- `src/app/jasa-desain/desainer/designer-workspace.module.css`
- `src/app/api/jasa-desain/designer-files/route.ts`
- `src/app/jasa-desain/admin/pesanan/page.tsx`
- `src/app/jasa-desain/admin/pesanan/actions.ts`
- `src/app/jasa-desain/admin/pesanan/request-manager.tsx`
- `docs/JASA-DESAIN-ALUR-PENUGASAN-SINKRON.md`

## Penerapan

1. Cadangkan folder proyek lokal.
2. Ekstrak ZIP patch ke root proyek dan izinkan file dengan nama sama diganti.
3. Jalankan `npm run dev` untuk pengujian lokal atau deploy seperti biasa.
4. Tidak perlu menjalankan migration SQL tambahan.
5. Buka Admin → Permintaan Pesanan. Pada pesanan yang sudah menjadi proyek, periksa nama dan email desainer yang tercatat.
6. Login menggunakan akun desainer dengan email yang sama. Proyek yang menunggu DP sekarang tampil dengan status terkunci.
7. Verifikasi DP melalui Admin. Setelah status menjadi Terjadwal, desainer dapat mulai mengerjakan dan mengunggah preview.
8. Uji unggah preview dan file final setelah masing-masing syarat pembayaran terpenuhi.

## Catatan

Patch tidak mengubah data proyek yang sudah ada, tidak membuat proyek duplikat, tidak mengubah persentase bagi hasil, dan tidak menyentuh modul Kelas Desain. Jika email desainer yang tercatat pada proyek berbeda dengan akun yang sedang digunakan, berarti penugasan sebelumnya memilih profil desainer yang berbeda; cocokkan email tersebut sebelum melakukan penugasan ulang.
