# Perbaikan Invoice DP PDF - Kiki Creator Jasa Desain

## Yang diperbaiki

- Setelah admin menerbitkan invoice DP, halaman Permintaan Pesanan menampilkan tombol **Unduh invoice DP PDF**.
- Pesanan yang sudah berstatus `converted` tetap menampilkan nomor invoice, nominal DP, jatuh tempo, dan tombol unduh setelah halaman dimuat ulang.
- PDF dibuat dari data invoice dan proyek yang sudah tersimpan di database. Perbaikan ini tidak membuat invoice baru dan tidak memerlukan migration SQL.
- PDF memuat logo Kiki Kreator, identitas klien, nomor dan tanggal invoice, kode proyek, layanan/paket, ringkasan output, nilai proyek, persentase dan nominal DP, pembayaran tercatat, sisa setelah DP, status, jatuh tempo, serta metode pembayaran aktif jika tersedia.
- Portal proyek klien juga menyediakan tombol **Unduh PDF invoice**.

## Keamanan

- Endpoint unduh admin memerlukan sesi Admin Jasa Desain.
- Endpoint unduh klien memerlukan sesi Portal Proyek yang aktif. Invoice tidak dibuka melalui URL publik.
- Klien tetap mengakses portal menggunakan kode proyek dan nomor WhatsApp terdaftar.

## Cara menggunakan pesanan yang sudah terbit

1. Buka **Jasa Desain → Permintaan Pesanan**.
2. Pilih periode pesanan yang sesuai dan buka pesanan yang sudah menjadi proyek.
3. Klik **Unduh invoice DP PDF**.
4. Kirim file PDF tersebut kepada klien sebagai lampiran WhatsApp.
5. Klien juga dapat masuk ke Portal Proyek dan mengunduh invoice dari bagian **Invoice & Pembayaran**.

Jangan klik **Terbitkan invoice DP** lagi untuk pesanan yang sudah berstatus `converted`. Perbaikan ini mengambil invoice DP yang sudah ada.

## File yang berubah

- `src/lib/jasa-desain/invoice-pdf.ts`
- `src/app/api/jasa-desain/admin/invoice/[invoiceId]/pdf/route.ts`
- `src/app/api/jasa-desain/proyek/invoice/[invoiceId]/pdf/route.ts`
- `src/app/jasa-desain/admin/pesanan/page.tsx`
- `src/app/jasa-desain/admin/pesanan/request-manager.tsx`
- `src/app/jasa-desain/admin/pesanan/request-manager.module.css`
- `src/app/jasa-desain/proyek/project-portal.tsx`
- `src/app/jasa-desain/proyek/project-portal.module.css`

## Pemeriksaan

Pemeriksaan sintaks TypeScript/TSX untuk seluruh file yang diubah berhasil. Build Next.js dan pengujian unduh PDF langsung belum dijalankan di lingkungan ini karena dependensi proyek (`node_modules`) tidak tersedia. `pdf-lib` sudah tercantum pada `package.json` proyek.
