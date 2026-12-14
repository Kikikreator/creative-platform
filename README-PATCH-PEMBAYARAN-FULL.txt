KIKI KREATOR — PATCH PEMBAYARAN DP / PENUH DAN AUDIT ALUR

Isi patch:
- Pengaturan admin untuk mengaktifkan/menonaktifkan pilihan pembayaran penuh.
- Klien dapat memilih DP sesuai persentase atau pembayaran penuh 100% dari portal privat.
- Perubahan skema mengubah jenis dan nominal invoice yang sama secara atomik sebelum bukti pembayaran dikirim.
- PDF invoice menampilkan label dan ringkasan pembayaran penuh dengan benar.
- Verifikasi pembayaran mengenali invoice DP, pembayaran penuh, dan pelunasan.
- Klien yang membayar penuh tidak menerima invoice pelunasan kedua setelah preview disetujui.
- Workspace desainer hanya menampilkan proyek setelah pembayaran awal diverifikasi.
- Revisi tambahan yang belum dibayar atau ditolak mengunci pengerjaan/unggah preview.
- Admin dapat mengirim kode proyek dan tautan portal melalui WhatsApp dengan pesan otomatis.

Pemasangan:
1. Backup source project dan database Supabase.
2. Ekstrak patch ke root folder creative-platform dan izinkan file dengan nama sama diganti.
3. Jalankan migration baru: supabase/migrations/20261210195000_jasa_design_full_payment_option.sql.
4. Jika migration 20261210183000_fix_jasa_design_portal_session_permissions.sql belum pernah dijalankan, jalankan juga satu kali. Jangan menjalankan ulang migration yang sudah diterapkan.
5. Jalankan npm install, npm run build, lalu npm run dev.
6. Buka Admin Jasa Desain > Pengaturan layanan. Pastikan DP awal dan opsi pembayaran penuh sudah sesuai.
7. Uji dari permintaan baru: admin pilih desainer dan jadwal, terbitkan invoice, kirim akses portal, klien pilih DP/full, unduh invoice terbaru, unggah bukti, admin verifikasi.
8. Uji kedua alur sampai selesai: DP harus membuat invoice pelunasan; pembayaran penuh harus langsung menuju penyerahan file final setelah preview disetujui.

Catatan:
- Invoice yang sudah diunduh sebelum klien mengganti pilihan DP/full menjadi tidak mutakhir. Gunakan PDF terbaru dari portal setelah klien menetapkan pilihan.
- Pengaturan pembayaran penuh berlaku pada pilihan yang belum dikunci oleh bukti pembayaran. Jika klien sudah memilih penuh, pilihan yang sudah diterbitkan tetap dapat dilanjutkan.
- Build Next.js penuh dan pengujian live Supabase belum dilakukan pada lingkungan penyusunan patch ini. Pemeriksaan sintaks TypeScript, import lokal, dan referensi class CSS dilakukan secara statis.
