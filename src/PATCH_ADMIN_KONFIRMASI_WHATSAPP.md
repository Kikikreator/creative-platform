# Kiki Kreator — Patch Konfirmasi Pengiriman Final oleh Admin

Patch ini menerapkan penyerahan final melalui WhatsApp secara manual. Tidak ada fitur upload file final di workspace desainer maupun di halaman admin.

## Perubahan

- Admin mendapat satu tombol **Konfirmasi file final sudah dikirim** pada detail proyek ketika status proyek `waiting_final_delivery` dan pembayaran proyek sudah lunas.
- Tombol mencatat bahwa admin telah mengirim file final secara manual melalui WhatsApp.
- Konfirmasi menjalankan RPC database yang memeriksa status proyek, total pembayaran, invoice yang belum lunas/menunggu verifikasi, penugasan desainer, dan pencatatan fee desainer.
- Dalam satu transaksi database, proyek berubah menjadi `completed`, progres menjadi 100%, event pengiriman WhatsApp dicatat, dan fee desainer berstatus `held` dipindahkan menjadi `available`.
- Status `completed` yang sama dibaca oleh akun admin, desainer, dan konsumen. Saldo `available` langsung masuk ke perhitungan saldo penarikan desainer.
- Workspace desainer hanya menyediakan unggah preview. Upload file final dan konfirmasi penyelesaian dari akun desainer dinonaktifkan.
- Label status menunggu pengiriman disesuaikan agar jelas bahwa tindakan berikutnya dilakukan admin.

## Pemasangan

1. Jalankan `supabase/migrations/20261214111500_admin_confirm_whatsapp_delivery.sql` melalui Supabase Dashboard → SQL Editor.
   - Migration ini menggunakan `CREATE OR REPLACE` pada RPC `admin_confirm_design_final_delivery`.
   - Jika migration versi sebelumnya yang mensyaratkan arsip final sudah sempat dijalankan, migration baru ini menggantinya dan menghapus syarat upload file final.
2. Ekstrak ZIP ini ke folder `src` proyek dan timpa file sesuai struktur direktori.
3. Restart server Next.js.
4. Buka Admin → Proyek → Detail proyek yang sudah lunas dan berstatus menunggu konfirmasi admin.
5. Kirim file final secara manual melalui WhatsApp. Setelah benar-benar terkirim, klik **Konfirmasi file final sudah dikirim**.

## Hasil yang diharapkan

- Proyek berpindah dari Proyek Aktif ke Selesai pada admin.
- Proyek berpindah ke tab Selesai pada workspace desainer.
- Portal konsumen menampilkan status Selesai dan riwayat konfirmasi admin.
- Fee desainer berubah dari ditahan menjadi tersedia untuk ditarik.

## Batasan pemeriksaan

Sintaks TypeScript/TSX dan keseimbangan CSS diperiksa. Build Next.js penuh dan eksekusi migration terhadap database Supabase belum dijalankan di lingkungan ini. RPC akan menolak penyelesaian bila pembayaran belum lunas, masih ada invoice belum beres, desainer belum ditetapkan, atau fee desainer belum tercatat.
