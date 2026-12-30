# Kiki Kreator — patch revisi dan pembayaran Jasa Desain (30 Desember 2026)

## Isi ZIP
Ini adalah salinan lengkap isi folder src yang dikirim sebelumnya, dengan perubahan terbatas pada Jasa Desain, komponen dokumen invoice, helper serta migration/test terkait. Tidak menghapus Kelas Desain, login, katalog, kalender, admin atau fitur penyerahan file akhir melalui WhatsApp. Tidak mengubah warna utama, layout, navigasi utama, dan metode pembayaran yang ada. Penambahan antarmuka hanya informasi/aksi workflow yang diperlukan.

## Yang berubah
- Kuota dihitung dari jumlah pengajuan yang tidak dibatalkan/ditolak, bukan sekadar nomor urut historis. Pengajuan kelebihan kuota masuk menunggu persetujuan klien.
- Persetujuan biaya menghasilkan satu invoice revisi secara transaksional; klik ulang mengembalikan invoice yang sama. Index unik menolak invoice atau pengajuan aktif ganda.
- Harga dasar disimpan terpisah dalam base_service_amount. Total proyek = harga dasar + invoice revisi/tambahan yang tidak void. Sudah dibayar = jumlah invoice paid. Sisa = total - pembayaran terverifikasi. Invoice DP/penuh sebelumnya tidak ditambah nominalnya.
- Pengajuan tambahan dapat dibatalkan sebelum bukti pembayaran dikirim/pengerjaan dimulai. Invoice yang belum dibayar dibatalkan (void), bukan dihapus. Riwayat tetap ada. Jangan batalkan bila sudah transfer; hubungi admin.
- Status invoice paid membuka pengerjaan desainer; status proof_submitted/unpaid/rejected atau data tidak terbaca tetap mengunci. Preview terbaru menyelesaikan revisi dan mengubah tahap proyek dalam transaksi yang sama.
- Persetujuan desain/penerbitan invoice akhir/konfirmasi pengiriman memeriksa revisi dan tagihan terbuka. Transaksi memakai project row locks.
- Portal menampilkan kuota, perkiraan biaya sebelum submit, tautan bayar langsung, status pembayaran, referensi, preview terbaru, dan invoice yang terpisah. Dashboard admin punya ringkasan tindak lanjut, tanpa membongkar layout lama. Designer dan portal memperbarui data berkala saat diperlukan.
- Verifikasi pembayaran dan pembagian fee desainer tetap menggunakan fungsi lama verify_design_invoice; konfirmasi pengiriman tetap menggunakan admin_confirm_design_final_delivery. Patch menambahkan wrapper database dengan pengecekan admin, locking dan rekonsiliasi pembayaran. Transfer/QRIS tetap memerlukan verifikasi admin; tidak menambahkan payment gateway.

## Pemasangan (wajib baca)
1. Backup folder src lama serta database Supabase (termasuk schema/functions). Gunakan staging/cloned database yang punya data contoh dan schema yang sama terlebih dahulu. Jangan deploy app baru sebelum migration berhasil.
2. Jangan mengulang migration lama yang sudah terpasang. Jika database belum menjalankan patch sebelumnya, jalankan migration lama pada urutan tanggalnya sesuai panduan awal.
3. Di Supabase SQL Editor staging, jalankan seluruh isi:
   supabase/migrations/20261230100000_sync_design_revision_workflow.sql
   Script dibungkus transaksi. RPC lama harus tersedia dengan signature:
   public.verify_design_invoice(uuid,text,text)
   public.admin_confirm_design_final_delivery(uuid)
   RPC lama tidak diganti. Jika signature/constraint/kolom berbeda, migration akan gagal; jangan hapus pengecekan atau jalankan potongan SQL secara paksa. Ambil definisi schema/fungsi yang sebenarnya untuk menyesuaikan patch.
4. Jika ada invoice ganda, invoice tanpa relasi revisi, atau harga dasar custom lama tidak dapat dipastikan, migration berhenti. Periksa terlebih dahulu data tersebut, invoice pembayaran awal, dan harga kesepakatan. Jangan void invoice yang sudah dibayar atau menebak nominal.
   Harga dasar lama diperoleh dari invoice full/snapshot fixed; untuk custom DP, kandidat total lama diperiksa terhadap invoice DP asli dan persentase DP. Jika tidak terbukti, rollback. Tidak mengubah nominal invoice historis. Invoice pelunasan lama yang salah perlu review admin, bukan otomatis mengubah nominal yang mungkin sudah ditransfer.
5. Jalankan script baca-saja supabase/sql/check_design_revision_billing_v2.sql. Tinjau hasil; normalnya kosong (kecuali data lama yang perlu rekonsiliasi). Jika ada ketidaksesuaian, jangan deploy sebelum menyelesaikannya.
6. Ekstrak ZIP di folder src project, dengan app, components, lib, supabase, proxy.ts berada di tingkat folder yang sama seperti sebelumnya. Pertahankan package.json, env, public assets, next config dan file project root lain yang tidak berada di ZIP. Jalankan build Next.js project dari root (misalnya npm run build) dan uji staging.
7. Setelah semua smoke test di bawah lulus, apply migration yang sama pada database produksi dalam maintenance window, jalankan kembali script pemeriksaan, deploy src revisi, dan restart server. Tidak perlu mengganti rekening/QRIS atau environment variables. Hindari menjalankan versi app lama setelah migration.
8. Bila perlu rollback: restore backup app dan database yang konsisten. Jangan drop kolom/function/index manual ketika sudah ada pembayaran baru; rekonsiliasi transaksi baru sebelum pemulihan.

## Checklist smoke test wajib (staging)
Gunakan paket Rp200.000, 2 revisi gratis, tambahan Rp25.000, DP 50%. Gunakan data dan bukti transfer dummy saja.
- [ ] Pesan paket fixed dan custom; ketentuan revisi disalin dari paket/penawaran. Pilih DP atau bayar penuh sebelum mengirim bukti.
- [ ] DP 100.000 -> bukti -> verifikasi admin -> desainer bisa mulai. Uji juga pembayaran awal ditolak dan unggah ulang.
- [ ] Preview pertama -> klien ajukan revisi 1 dan 2 secara berurutan setelah tiap preview baru. Tidak ada invoice tambahan.
- [ ] Revisi 3 menampilkan Rp25.000; desainer terkunci. Klien belum menyetujui biaya: tidak ada invoice, total tetap 200.000, persetujuan desain dan revisi lain ditolak.
- [ ] Setujui revisi -> invoice 25.000, total 225.000, dibayar 100.000, sisa 125.000. Coba klik dari dua tab: tetap satu invoice aktif. PDF dan portal menampilkan status konsisten.
- [ ] Kirim bukti revisi -> terkunci. Admin tolak -> tetap terkunci; upload ulang -> verifikasi -> dibayar 125.000, sisa 100.000. Desainer dapat update progres & unggah preview; cek fee tercatat hanya sekali sesuai kebijakan yang lama.
- [ ] Revisi 4 -> 25.000 lagi. Batalkan sebelum transfer -> invoice void, total kembali 225.000, nomor riwayat tidak digunakan ulang, desainer tidak menerima pekerjaan tersebut.
- [ ] Coba batal dari tab lain ketika bukti menunggu verifikasi atau telah lunas; ditolak.
- [ ] Setujui preview terakhir -> tepat satu invoice final Rp100.000. Verifikasi -> total = dibayar Rp225.000. Tidak ada revisi terbuka. Admin konfirmasi file final via WA, status completed, fee tersedia sesuai sistem lama.
- [ ] Ulangi dengan bayar penuh awal 200.000: revisi 25.000 -> total 225.000, setelah lunas final tidak menimbulkan invoice pelunasan. Cek testimoni.
- [ ] Uji perangkat mobile, tombol bayar invoice, upload lampiran/link, pembukaan akses desainer otomatis (refresh maksimum sekitar 30 detik), dashboard dan dokumen invoice.
- [ ] Uji akses klien lintas kode/ID, admin tanpa otorisasi, desainer yang tidak ditugaskan: ditolak.
- [ ] Jalankan lagi SQL pemeriksaan, bandingkan pendapatan dan fee dengan invoice paid.

## Verifikasi yang sudah dilakukan pada ZIP ini
- 15 unit tests logika kuota, invoice-linked payment gate, pembatalan dan ringkasan hitungan (Node 24).
  Perintah dari folder src: node --experimental-strip-types --test tests/revision-billing.test.mjs
- Pemeriksaan sintaks TypeScript non-TSX yang berubah, perbandingan isi ZIP dan file asli.
- Belum menjalankan full build Next.js, render browser, atau migration/RPC pada PostgreSQL/Supabase aktif. ZIP asli hanya berisi src, tidak termasuk package.json, node_modules, schema/fungsi dasar Supabase lengkap atau konfigurasi database. Unit test tidak menggantikan smoke test integrasi SQL, terutama pembayaran, fee, dan data legacy.
