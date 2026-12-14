KIKI KREATOR — PERBAIKAN HYDRATION DAN PEMILIHAN INVOICE PORTAL KLIEN

Perubahan pada ZIP ini:
1. Pemilihan invoice utama di halaman Pembayaran sekarang memprioritaskan invoice DP/pembayaran penuh yang masih menunggu pembayaran.
2. Invoice pelunasan dan tagihan tambahan tidak lagi dapat menggantikan invoice DP/full hanya karena urutan array.
3. Riwayat invoice diurutkan secara deterministik berdasarkan created_at, lalu id sebagai pembanding kedua.
4. Query invoice, event, revisi, file, dan metode pembayaran memakai urutan pembanding kedua agar hasil konsisten.
5. Format tanggal/waktu portal menggunakan zona waktu eksplisit (tanggal kalender UTC dan waktu Asia/Jakarta) untuk menghindari perbedaan render server-browser.

File yang diubah:
- app/jasa-desain/proyek/project-portal-section.tsx
- lib/jasa-desain/project-portal-data.ts

Cara memasang:
1. Backup folder src yang sekarang digunakan.
2. Ekstrak isi ZIP ini ke folder src proyek dan timpa file lama.
3. Hentikan server Next.js (Ctrl+C).
4. Jalankan kembali npm run dev.
5. Buka ulang portal klien dengan hard refresh (Ctrl+Shift+R).
6. Masuk ke menu Pembayaran dan periksa invoice utama.

Catatan:
- Tidak ada perubahan atau perintah SQL baru.
- Tidak ada perubahan pada data invoice di database.
- Perubahan ini hanya memperbaiki pemilihan data dan konsistensi render di portal.
- ZIP yang diberikan berisi source sesuai file yang diunggah pengguna; package.json/node_modules memang tidak termasuk dalam arsip sumber awal sehingga build penuh tidak dapat dijalankan di lingkungan pemeriksaan ini.
