# Kiki Creator — Sinkronisasi Admin, Desainer, dan Portal Konsumen

## Temuan audit

Proyek yang baru dikonfirmasi admin disimpan dengan status `waiting_dp_payment`. Penugasan desainer tersimpan pada `design_orders.assigned_designer_id` dan menunjuk ke `design_team_members.id`. Namun, halaman workspace desainer sebelumnya hanya mengambil status pengerjaan setelah DP diverifikasi. Akibatnya, proyek yang sudah ditugaskan tetapi masih menunggu DP tidak terlihat pada akun desainer.

Selain itu, endpoint unggah file desainer sebelumnya memakai cookie Supabase standar, bukan cookie autentikasi khusus Jasa Desain (`kiki_design_auth`). Pada proses unggah file final, endpoint juga memanggil variabel `context` yang tidak pernah dideklarasikan. Kedua masalah tersebut dapat menggagalkan unggah preview/final.

## Alur yang berlaku

1. Admin menerima dan meninjau permintaan.
2. Admin memilih akun desainer, tanggal mulai, target selesai, dan ketentuan harga/revisi.
3. Sistem membuat satu baris `design_orders`, mengisi `assigned_designer_id`, membuat invoice DP, dan menghasilkan kode proyek.
4. Proyek langsung muncul pada workspace desainer sebagai `Menunggu DP`. Brief dan jadwal dapat dilihat, tetapi progres dan unggah preview masih terkunci.
5. Setelah bukti DP diverifikasi admin, status berubah menjadi `scheduled`. Desainer dapat mulai memperbarui progres.
6. Desainer mengunggah preview; klien melihat preview pada portal privat dan dapat menyetujui atau mengajukan revisi.
7. Setelah preview disetujui, admin menerbitkan invoice pelunasan. Desainer melihat status `Menunggu pelunasan klien` dan belum dapat mengunggah file final.
8. Setelah pelunasan diverifikasi, status berubah menjadi `waiting_final_delivery`; desainer dapat mengunggah file final.
9. Setelah file final berhasil diserahkan, proyek menjadi `completed` dan fee desainer yang ditahan menjadi tersedia sesuai aturan keuangan.

## Pembagian area

- **Admin:** dashboard operasional, permintaan pesanan, penugasan, manajemen desainer, penjadwalan, katalog/paket, pengaturan DP dan revisi, invoice, verifikasi pembayaran, pendapatan, dan analisis.
- **Desainer:** daftar proyek yang ditugaskan, brief, kalender kerja, progres, catatan revisi, unggah preview, dan unggah final.
- **Portal konsumen privat:** kode proyek + nomor WhatsApp, kalender proyek, tracking, revisi, invoice, pembayaran, preview, dan file final.

Ketiga area membaca satu record proyek yang sama pada `design_orders`; tidak dibuat salinan proyek untuk masing-masing dashboard.

## Perubahan source

- Workspace desainer sekarang mengambil `waiting_dp_payment` dan `waiting_final_payment` selain status pengerjaan.
- Proyek yang menunggu pembayaran ditampilkan sebagai kartu read-only dengan alasan penguncian yang jelas.
- Ditambahkan kalender kerja desainer dari tanggal mulai dan target selesai proyek yang ditugaskan.
- Pilihan desainer pada admin menampilkan email agar akun dengan nama tampilan sama tidak tertukar.
- Ringkasan permintaan yang sudah menjadi proyek menampilkan nama dan email desainer yang benar-benar tersimpan.
- Endpoint unggah preview/final menggunakan sesi autentikasi khusus Jasa Desain dan memanggil RPC penyelesaian melalui klien sesi yang benar.

## Database dan keamanan

Tidak ada migration SQL tambahan untuk patch ini. Struktur `assigned_designer_id`, kebijakan RLS desainer, fungsi pembuatan proyek, dan alur invoice yang sudah ada dipertahankan. Kelas Desain tidak diubah. Service-role key tetap hanya digunakan di server untuk operasi file privat.
