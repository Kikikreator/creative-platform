KIKI KREATOR - PERBAIKAN PILIHAN DP / PEMBAYARAN PENUH

Temuan dari pengujian database:
- Fungsi public.set_design_initial_payment_plan berhasil mengubah payment_plan menjadi full.
- Invoice berubah menjadi full dan nominal Rp50.000.
- Karena SQL berhasil, perbaikan difokuskan pada sesi cookie portal dan komunikasi API.

Perubahan patch:
1. Nama cookie sesi portal diubah menjadi kiki_design_project_session_v2.
2. Saat klien masuk melalui Lacak Pesanan, cookie lama dan semua variasi path dibersihkan.
3. Cookie sesi baru disimpan pada path root (/), sehingga tersedia untuk halaman portal dan API /api/jasa-desain/*.
4. Logout mencabut sesi aktif dan membersihkan cookie baru maupun cookie lama.
5. API perubahan skema pembayaran memberikan pesan diagnostik yang lebih jelas saat sesi atau RPC gagal.
6. Komponen pembayaran memilih invoice DP/full terbaru jika ada riwayat invoice sebelumnya.

CARA MEMASANG:
A. Ekstrak ZIP full source ke folder src proyek dan timpa file lama, ATAU gunakan ZIP patch untuk mengganti file yang tercantum di dalamnya.
B. Restart server Next.js (hentikan server lalu jalankan npm run dev kembali).
C. Di portal klien, klik Keluar.
D. Masuk kembali melalui Jasa Desain > Lacak Pesanan dengan kode proyek dan WhatsApp yang sama.
E. Buka Pembayaran, pilih Bayar Penuh, lalu tunggu halaman memuat ulang.
F. Periksa invoice: invoice yang sama harus berubah menjadi jenis full dengan nominal Rp50.000, bukan membuat invoice baru.

PENTING:
- Tidak perlu menjalankan SQL migration tambahan untuk patch ini.
- Pengujian SQL sebelumnya sudah membuktikan fungsi database berjalan. Pastikan hasil pengujian dibatalkan oleh ROLLBACK sehingga data produksi tetap DP sebelum uji dari portal.
- Setelah login ulang, jika masih gagal, kirim pesan error yang tampil di bawah pilihan skema pembayaran. API sekarang mengembalikan pesan yang lebih spesifik.
