KIKI KREATOR — PORTAL HYDRATION FIX v2

Perbaikan berdasarkan tiga screenshot terbaru:

1. ProjectPortalSection sekarang merender placeholder yang sama di server dan pada render pertama browser. Konten privat yang bergantung pada snapshot sesi/invoice baru dimount setelah hydration selesai. Ini mencegah perbedaan cabang invoice dan status antara HTML server dan render browser.
2. PaymentSection tidak lagi memakai useEffect untuk mengganti metode pembayaran tepat setelah render awal. Metode yang tersimpan pada invoice dipilih melalui lazy initializer useState.
3. Label status waiting_dp_payment diseragamkan menjadi "Menunggu pembayaran DP" pada komponen portal baru. File portal lama juga dipertahankan dengan label yang sama.

File yang diubah:
- app/jasa-desain/proyek/project-portal-section.tsx

Catatan label:
- Label pada komponen aktif diseragamkan menjadi "Menunggu pembayaran DP". Komponen portal lama sudah memakai label tersebut dan tidak dipakai oleh route aktif.

PENTING — bersihkan cache Turbopack setelah memasang:
1. Hentikan server dev dengan Ctrl+C.
2. Dari root proyek Next.js (folder yang berisi package.json), jalankan PowerShell:
   if (Test-Path .next) { Remove-Item -Recurse -Force .next }
3. Pastikan file patch ditempatkan di folder src/app/... sesuai struktur proyek.
4. Jalankan npm run dev.
5. Buka browser baru atau lakukan Ctrl+Shift+R.

Catatan:
- Tidak ada SQL yang perlu dijalankan.
- Tidak ada data Supabase yang diubah.
- Portal klien bersifat privat; karena itu konten utama dimuat setelah hydration. Ada placeholder singkat "Memuat portal proyek..." sebelum konten tampil.
- Pemeriksaan build Next.js penuh tidak dapat dilakukan karena arsip source yang diterima tidak menyertakan package.json dan node_modules. Sintaks file TSX diperiksa terpisah.
