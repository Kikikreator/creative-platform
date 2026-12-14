# Kiki Kreator — Tahap 2: Sistem Pemesanan Konsumen

## Tujuan

Menyediakan alur permintaan jasa desain yang jelas, berurutan, dan dapat diproses admin tanpa membuka akses login pada area konsumen.

## Alur konsumen

1. Konsumen membuka detail salah satu layanan dari katalog.
2. Konsumen memilih paket harga aktif atau memilih custom quotation.
3. Konsumen mengisi nama, domisili, nomor WhatsApp, email opsional, serta nama brand/usaha/instansi opsional.
4. Konsumen mengisi brief yang berubah mengikuti kategori layanan.
5. Konsumen dapat menambahkan tautan referensi dan mengunggah file referensi.
6. Konsumen dapat menyampaikan preferensi tanggal mulai dan target selesai. Tanggal ini belum menjadi jadwal final.
7. Konsumen menyetujui pernyataan penggunaan data dan materi, lalu mengirim permintaan.
8. Sistem menyimpan permintaan dan menampilkan nomor referensi permintaan.
9. Konsumen menekan tombol konfirmasi WhatsApp. Pesan otomatis berisi nama, domisili, nomor WhatsApp, layanan, paket, dan nomor permintaan.
10. Admin memeriksa brief, memilih desainer, menetapkan jadwal, dan menerbitkan invoice DP pada tahap operasional admin.

## Form brief dinamis

| Kategori | Data utama |
|---|---|
| Social Media Design | Platform, format konten, tema, materi teks, gaya visual, warna brand |
| Poster & Flyer | Nama acara, jenis kebutuhan, tanggal acara, lokasi/media, ukuran, informasi wajib |
| Banner & Spanduk | Jenis media, ukuran, orientasi, lokasi penggunaan, teks wajib |
| Logo & Branding | Nama brand, bidang usaha, target pasar, karakter brand, cerita brand, preferensi visual |
| Brosur & Katalog | Format, jumlah halaman, ukuran, produk/layanan, materi informasi |
| Packaging & Label | Nama produk, jenis kemasan, ukuran, detail produk, informasi wajib, spesifikasi cetak |
| Undangan Digital | Jenis acara, nama pihak, tanggal, waktu, lokasi, Google Maps, informasi tambahan |

## Harga pada tahap pemesanan

- Konsumen dapat memilih paket aktif yang dibuat admin pada tabel `design_packages`.
- Konsumen dapat memilih custom quotation jika kebutuhan tidak sesuai paket.
- Harga dan estimasi paket ditampilkan sebelum konsumen mengirim brief.
- Harga final tetap diperiksa admin sebelum invoice DP diterbitkan.
- Untuk bundling saat ini, admin dapat membuat pilihan paket terpisah, misalnya Single Feed, 3 Feed, 5 Feed, atau 10 Feed. Penghitungan kuantitas bertingkat otomatis dan editor aturan harga terperinci menjadi bagian pengembangan dashboard pengaturan harga admin.

## Upload referensi

- Format yang diterima: JPG, PNG, WEBP, PDF.
- Maksimal 5 file per permintaan.
- Maksimal 10 MB per file dan 25 MB total.
- API membuat signed upload token untuk setiap file; browser mengunggah langsung ke Supabase Storage agar file 10 MB tidak melewati batas payload serverless Vercel.
- File sementara disimpan pada bucket privat `design-project-private`, path `order-pending/{batch_id}/...`.
- Saat permintaan dikirim, server mengunduh dan memeriksa signature dasar file, lalu memindahkannya ke `order-requests/{request_id}/...`.
- Metadata disimpan pada `design_order_requests.reference_files`.
- Tidak ada URL publik untuk file referensi. Halaman admin membuat signed URL berdurasi 15 menit setelah role admin diverifikasi.
- Sesi signed upload dibatasi 10 kali per 30 menit per hash IP. File sementara yang gagal dikirim dibersihkan saat proses gagal; pembersihan objek dari formulir yang ditinggalkan sebelum submit dapat dijadwalkan pada tahap audit.

## Privasi dan pembagian tugas

- Area konsumen tidak memiliki tombol login.
- Konsumen tidak memilih atau melihat daftar desainer pada formulir.
- `preferred_designer_id` disimpan `NULL`; admin menentukan penugasan.
- Nomor permintaan `REQ-...` hanya untuk komunikasi awal, bukan kode proyek.
- Kode proyek tetap dibuat saat invoice DP diterbitkan, sesuai alur portal yang telah disepakati.
- Nomor WhatsApp admin menggunakan `NEXT_PUBLIC_JASA_DESAIN_ADMIN_WHATSAPP`; jika variabel belum diisi, aplikasi memakai nomor kontak admin Kiki Kreator yang sudah digunakan pada halaman Kelas Desain.
- Pembatasan permintaan: maksimal 5 permintaan per 30 menit per hash IP.

## Migration tambahan

Jalankan file berikut setelah migration katalog dan order portal sebelumnya sudah berhasil:

`supabase/migrations/20261210_jasa_desain_order_references.sql`

Migration ini hanya menambahkan:
- `customer_city` pada `design_order_requests`.
- `reference_files` JSONB dengan default array kosong dan validasi tipe array.
- `design_order_upload_attempts` untuk pembatasan pembuatan sesi unggah.

Migration tidak menghapus atau mengganti data yang sudah ada.

## Tombol Instal Aplikasi

Floating button Instal Aplikasi/Cara Instal telah dihapus dari seluruh website. Registrasi service worker tetap dipertahankan agar perilaku cache/offline yang sudah ada tidak berubah.

## File implementasi utama

- `src/app/jasa-desain/pesan/order-request-form.tsx`
- `src/app/jasa-desain/pesan/order-request-form.module.css`
- `src/app/api/jasa-desain/orders/route.ts`
- `src/app/api/jasa-desain/order-uploads/route.ts`
- `src/app/jasa-desain/admin/pesanan/page.tsx`
- `src/app/jasa-desain/admin/pesanan/request-manager.tsx`
- `src/app/jasa-desain/admin/pesanan/request-manager.module.css`
- `src/components/pwa/pwa-register.tsx`
- `src/app/globals.css`

## Pengujian

1. Pastikan migration tambahan berhasil.
2. Buka detail layanan yang memiliki paket aktif.
3. Pilih paket, isi data diri, dan periksa brief yang tampil sesuai kategori.
4. Unggah gambar dan PDF referensi; uji batas jumlah dan ukuran file.
5. Kirim permintaan dan pastikan nomor permintaan tampil.
6. Klik konfirmasi WhatsApp dan periksa isi pesan otomatis.
7. Login sebagai admin, buka Permintaan Pesanan, dan pastikan domisili, brief, tautan, serta file referensi dapat dilihat.
8. Pastikan tidak ada pilihan desainer pada formulir konsumen.
9. Pastikan tombol Instal Aplikasi tidak muncul pada halaman Kelas Desain maupun Jasa Desain.
10. Uji desktop, tablet, dan mobile.
