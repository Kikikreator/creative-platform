# Patch Jasa Desain — Alur WhatsApp

Patch dibuat dari arsip sumber terbaru `src(1).zip`. ZIP ini hanya berisi 41 file yang diubah/ditambahkan, dan README ini. Tidak ada file lama yang dihapus. Jangan mengganti seluruh folder src.

## Pemasangan (uji dahulu di staging)

1. Backup kode dan database Supabase.
2. Pastikan migration `20261230100000_sync_design_revision_workflow.sql` dan RPC admin/fee lama sudah terpasang. Jangan menjalankan ulang SQL link admin satu pintu lama (fingerprint RPC telah berubah setelah patch ini).
3. Jalankan **hanya migration baru** berikut di SQL Editor Supabase: `supabase/migrations/20261231120000_design_whatsapp_workflow.sql`. Seluruh perubahan SQL berjalan dalam transaksi. Jangan lanjutkan jika migration gagal.
4. Ekstrak ZIP ke lokasi yang sama dengan isi arsip src(1).zip, yaitu direktori yang berisi app/, components/, lib/, supabase/, proxy.ts. Timpa hanya file yang ada di patch. Jangan hapus file lain.
5. Di root proyek Next.js, jalankan `npx tsc --noEmit` dan `npm run build` dengan dependensi proyek yang sudah terpasang. Restart server/deploy setelah build berhasil.
6. Bila menggunakan staging, uji skenario di bawah. Jika semua berhasil baru jalankan migration dan deploy kode ke produksi dalam satu window pemeliharaan.

## Alur baru

- Klien pesan dan kirim brief/referensi seperti sebelumnya. Pembayaran awal tetap DP atau full, dengan bukti transfer dan verifikasi admin.
- Desainer memperbarui progres dan status dari Tugas saya. Saat 100%, simpan lalu klik Kabari Admin via WhatsApp. Nomor admin mengikuti nomor WA yang sudah ada di website. Pesan diisi otomatis, pengiriman tetap manual melalui WhatsApp.
- Preview, revisi, ACC, dan final ditangani melalui WA; web tidak menerima lagi upload preview atau form revisi. Admin memeriksa ACC di detail proyek atau di menu Verifikasi Pembayaran, menambahkan biaya revisi dan catatan bila ada, dan mengonfirmasi bahwa kesepakatan telah terjadi.
- Jika sisa nol, langsung siap kirim. Jika sisa positif, hanya satu invoice pelunasan. Pembayaran dan unggah bukti pelunasan tetap di portal.
- Setelah pembayaran lunas, admin benar-benar kirim file via WA, lalu klik konfirmasi selesai. Fee menggunakan RPC ledger lama, dengan pemeriksaan agar verifikasi/konfirmasi dibatalkan bila pencatatan fee belum konsisten.
- Portal dummy mempunyai pilihan DP, DP + revisi, Full siap kirim, Full + revisi, dan selesai. Dummy tidak melakukan transaksi.

## Data historis dan billing

Kolom baru di design_orders: final_revision_fee, final_revision_note, final_legacy_balance, final_acc_confirmed_at. Total = harga dasar + invoice revision/additional lama yang tidak void + biaya revisi manual + saldo tagihan lama yang digabung. Amount paid = jumlah invoice paid. Invoice final yang sudah diterbitkan tidak diubah/duplikasi. Jika ada invoice revision/additional lama unpaid/rejected saat ACC, saldo itu digabung dalam final dan invoice lama ditandai void tanpa menghapus data. Jika sudah ada bukti transfer pending, verifikasi/tolak terlebih dahulu agar tidak ada pembayaran ganda. Masukkan hanya biaya revisi BARU pada input manual (yang lama sudah dihitung). Bukti transfer dan file referensi awal tetap aktif. Jika data historis tidak konsisten atau invoice final yang sudah terbit masih disertai tagihan lama, RPC menolak perubahan; rekonsiliasi dahulu, jangan paksa mengubah nominal invoice.

## Pengujian

Contoh harga paket Rp200.000, DP Rp100.000 (50%):

| Kasus | Biaya revisi | Invoice final | Status setelah ACC |
|---|---:|---:|---|
| DP tanpa revisi | 0 | 100.000 | waiting_final_payment |
| DP dengan revisi | 25.000 | 125.000 | waiting_final_payment |
| Full tanpa revisi | 0 | tidak ada | waiting_final_delivery |
| Full dengan revisi | 25.000 | 25.000 | waiting_final_payment |

Di lingkungan ini: 41 tes Node lulus (termasuk empat perhitungan dan fixture portal dummy; 17 file .ts lolos pemeriksaan sintaks Node). Ini BUKAN hasil build Next.js, pemeriksaan tipe TSX, atau pengujian database nyata. Arsip sumber hanya berisi src, tanpa package.json, node_modules, tsconfig, akses database, dan definisi RPC fee lama lengkap. Oleh sebab itu build, UI live, RPC verifikasi/pencairan fee end-to-end dan kondisi database nyata masih harus diuji. Tidak ada migration yang dijalankan pada database produksi.

Jalankan tes unit: `node --experimental-strip-types --test tests/*.test.mjs` dari direktori yang berisi tests/. Assertion role preview yang sudah kedaluwarsa disesuaikan dengan alur role switch aktual, dan assertion preview/revisi lama disesuaikan karena fitur tersebut sengaja dihentikan.

Opsional (setelah migration):
- `supabase/sql/check_design_whatsapp_workflow.sql`: audit read-only untuk saldo, invoice final, dan fee.
- `supabase/sql/test_design_whatsapp_workflow_staging.sql`: skrip transaksi rollback untuk 4 proyek dummy staging yang sudah mempunyai invoice awal paid dan fee held. Isi UUID dummy/admin staging sesuai petunjuk file. Jangan jalankan di produksi. Simulasi status bukti hanya di DB; tes upload nyata dilakukan melalui UI staging.
- Tes manual: pesan dummy, upload referensi, verifikasi awal, update progres 100%, cek pesan WA, ACC dan nominal, cek invoice di portal, upload bukti (bila ada final), verifikasi, konfirmasi selesai, cek saldo desainer available. Uji dua akun desainer: proyek milik desainer lain tidak boleh dapat diubah. Coba URL lama: redirect atau HTTP 410.

## Daftar file (41)

- `app/api/jasa-desain/approve/route.ts` — diubah
- `app/api/jasa-desain/designer-files/complete/route.ts` — diubah
- `app/api/jasa-desain/designer-files/route.ts` — diubah
- `app/api/jasa-desain/payment-proof/route.ts` — diubah
- `app/api/jasa-desain/revisions/approve-fee/route.ts` — diubah
- `app/api/jasa-desain/revisions/cancel/route.ts` — diubah
- `app/api/jasa-desain/revisions/route.ts` — diubah
- `app/jasa-desain/admin/hasil-desain/page.tsx` — diubah
- `app/jasa-desain/admin/invoice/actions.ts` — diubah
- `app/jasa-desain/admin/invoice/page.tsx` — diubah
- `app/jasa-desain/admin/invoice/verification-manager.tsx` — diubah
- `app/jasa-desain/admin/notifications.ts` — diubah
- `app/jasa-desain/admin/page.tsx` — diubah
- `app/jasa-desain/admin/preview/contoh-file/route.ts` — diubah
- `app/jasa-desain/admin/preview/klien/[projectId]/[[...section]]/page.tsx` — diubah
- `app/jasa-desain/admin/proyek/actions.ts` — diubah
- `app/jasa-desain/admin/proyek/final-billing-form.tsx` — baru
- `app/jasa-desain/admin/proyek/page.tsx` — diubah
- `app/jasa-desain/admin/proyek/project-admin-manager.tsx` — diubah
- `app/jasa-desain/admin/revisi/page.tsx` — diubah
- `app/jasa-desain/desainer/actions.ts` — diubah
- `app/jasa-desain/desainer/designer-data.ts` — diubah
- `app/jasa-desain/desainer/designer-workspace.tsx` — diubah
- `app/jasa-desain/desainer/pengiriman/page.tsx` — diubah
- `app/jasa-desain/desainer/revisi/page.tsx` — diubah
- `app/jasa-desain/proyek/desain/page.tsx` — diubah
- `app/jasa-desain/proyek/file/page.tsx` — diubah
- `app/jasa-desain/proyek/project-portal-section.tsx` — diubah
- `app/jasa-desain/proyek/project-portal-shell.tsx` — diubah
- `app/jasa-desain/proyek/revisi/page.tsx` — diubah
- `app/jasa-desain/workspace-shell.tsx` — diubah
- `components/jasa-desain/invoice-document-preview.tsx` — diubah
- `lib/jasa-desain/dummy-portal-data.ts` — diubah
- `lib/jasa-desain/final-billing.ts` — baru
- `lib/jasa-desain/invoice-pdf.ts` — diubah
- `lib/jasa-desain/project-portal-data.ts` — diubah
- `supabase/migrations/20261231120000_design_whatsapp_workflow.sql` — baru
- `supabase/sql/check_design_whatsapp_workflow.sql` — baru
- `supabase/sql/test_design_whatsapp_workflow_staging.sql` — baru
- `tests/design-admin-preview.test.mjs` — diubah
- `tests/design-whatsapp-workflow.test.mjs` — baru
