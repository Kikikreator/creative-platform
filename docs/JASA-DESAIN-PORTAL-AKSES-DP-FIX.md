# Perbaikan Portal Konsumen dan Alur Pembayaran DP

## Keputusan alur

1. Admin mengonversi permintaan menjadi proyek dan menerbitkan invoice DP.
2. Kode proyek langsung dapat digunakan untuk masuk ke Portal Proyek Konsumen. Konsumen tidak perlu menunggu pembayaran untuk mendapatkan akses.
3. Konsumen masuk menggunakan kode proyek dan nomor WhatsApp terdaftar.
4. Konsumen melihat invoice, rekening/QRIS aktif dari tabel `payment_methods`, lalu mengunggah bukti pembayaran dari portal.
5. Invoice berubah menjadi `proof_submitted` dan masuk ke halaman Verifikasi Pembayaran admin.
6. Jika admin menyetujui bukti DP, RPC `verify_design_invoice` mengubah invoice menjadi `paid` dan status proyek menjadi `scheduled`.
7. Workspace desainer sudah menampilkan proyek saat `waiting_dp_payment`, tetapi aksi pengerjaan dan unggah preview tetap terkunci sampai status DP diverifikasi.
8. Setelah preview disetujui konsumen, admin menerbitkan invoice pelunasan. Konsumen mengunggah bukti pelunasan melalui portal yang sama. File final baru dapat diserahkan setelah pembayaran terkait diverifikasi.

## Perubahan source

- `src/lib/jasa-desain/security.ts`: normalisasi nomor WhatsApp menerima format `08...`, `8...`, `62...`, `+62...`, dan `0062...`.
- `src/app/api/jasa-desain/track/route.ts`: pencarian proyek dilakukan berdasarkan kode proyek, lalu nomor dari kolom `whatsapp_normalized` dan `whatsapp_number` dinormalisasi sebelum dicocokkan. Tidak ada syarat invoice harus lunas untuk membuat sesi portal.
- `src/app/jasa-desain/lacak/project-track-form.tsx`: penjelasan akses portal diperjelas bahwa pembayaran dilakukan setelah konsumen masuk.
- `src/app/jasa-desain/proyek/page.tsx`: mengambil catatan verifikasi invoice untuk ditampilkan kepada konsumen.
- `src/app/jasa-desain/proyek/project-portal.tsx` dan CSS-nya: menampilkan tahap pembayaran DP, bukti menunggu verifikasi, bukti ditolak, pelunasan, serta status pembayaran per invoice.
- `src/lib/jasa-desain/invoice-pdf.ts`: jika belum ada metode pembayaran aktif, invoice mengarahkan konsumen ke portal untuk melihat metode pembayaran terbaru.

## Database

Tidak ada migration baru untuk perubahan ini. Struktur yang dipakai sudah tersedia pada migration Jasa Desain sebelumnya, termasuk `design_orders`, `design_invoices`, `design_project_access_sessions`, dan RPC `verify_design_invoice`.

Rekening dan QRIS di Portal Konsumen tetap mengambil sumber yang sama dengan halaman pembayaran Kelas Desain, yaitu tabel `payment_methods` dengan `is_active = true`. QR image menggunakan URL publik atau path objek pada bucket `payment-methods`.

## Pengujian manual

1. Buat permintaan pesanan baru dan konversi menjadi proyek melalui admin.
2. Pastikan invoice DP dan kode proyek terbit.
3. Buka `/jasa-desain/lacak`, masukkan kode proyek serta nomor WhatsApp dari invoice. Portal harus terbuka meskipun invoice berstatus `unpaid`.
4. Pastikan portal menampilkan nominal DP, invoice, rekening/QRIS aktif, dan formulir unggah bukti.
5. Unggah bukti pembayaran. Status invoice harus menjadi `proof_submitted` dan muncul pada halaman admin Verifikasi Pembayaran.
6. Tolak bukti untuk menguji pengunggahan ulang; pastikan catatan admin tampil.
7. Setujui bukti DP. Status invoice harus menjadi `paid`, status proyek menjadi `scheduled`, dan tugas tetap terlihat di workspace desainer.
8. Pastikan desainer dapat mulai bekerja setelah DP diverifikasi, bukan sebelumnya.

## Catatan verifikasi

Pemeriksaan sintaks TypeScript/TSX untuk seluruh file yang diubah berhasil. Build Next.js dan pengujian terhadap project Supabase aktif tetap perlu dijalankan pada lingkungan pengembangan yang memiliki seluruh dependency dan environment variable proyek.
