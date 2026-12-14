KIKIKREATOR - PATCH PEMBAYARAN JASA DESAIN

Yang diperbaiki:
1. Cookie sesi portal klien sekarang menggunakan path "/" agar terkirim ke /api/jasa-desain/*
   (penyebab utama error "Sesi proyek berakhir" saat memilih Bayar Penuh).
2. Logout menghapus cookie lama dan cookie baru.
3. Metode pembayaran Jasa Desain memakai tabel terpisah design_payment_methods.
   Ini mencegah penambahan rekening/QRIS Jasa Desain mengubah checkout Kelas Desain.
4. Rekening Jago Syariah, Hana Bank, dan QRIS Kiki Kreator ditambahkan melalui migration SQL.
5. Upload bukti pembayaran memvalidasi metode pembayaran dari tabel Jasa Desain yang baru.

LANGKAH PEMASANGAN:
A. Jalankan file:
   supabase/migrations/20261210120000_create_design_payment_methods.sql
   melalui Supabase Dashboard > SQL Editor > Run.

B. Pastikan file QRIS sudah ada di bucket Storage public "payment-methods" dengan nama:
   qris-kiki-creator-design.jpeg

C. Ganti folder src lokal dengan isi ZIP patch/full source yang disertakan, lalu restart Next.js.

D. Klien harus keluar dari portal lalu masuk kembali melalui /jasa-desain/lacak agar cookie sesi
   baru tersimpan dengan path root. Setelah itu uji pilihan Bayar Penuh dan DP.

CATATAN:
- account_name untuk rekening Jago Syariah dan Hana Bank dibiarkan NULL karena nama pemilik
  rekening belum diberikan. Tambahkan nama pemilik sebenarnya di tabel design_payment_methods
  setelah dikonfirmasi.
- Kelas Desain tidak diubah; tabel payment_methods lama tetap digunakan oleh Kelas Desain.
