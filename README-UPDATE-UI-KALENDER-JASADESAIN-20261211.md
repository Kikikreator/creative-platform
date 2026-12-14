# Kiki Kreator — Jasa Desain
## Update audit UI, kalender umum, dan Aktivitas Desain

### Perubahan

1. **Standar tipografi Jasa Desain**
   - Menambahkan `src/app/jasa-desain/design-typography.css` dan mengaktifkannya dari layout Jasa Desain.
   - Menggunakan system font stack yang lebih netral dan konsisten untuk modul Jasa Desain.
   - Menata ulang hierarki heading, isi, label, teks bantuan, tombol, dan kontrol formulir.
   - Mengurangi penggunaan bobot font yang terlalu tebal.
   - Menyeragamkan ukuran tombol keluar dan filter periode.
   - Menjaga jarak ikon dan teks serta mencegah ikon menyusut.
   - Menerapkan standar pada modal konfirmasi dan notifikasi khusus Jasa Desain.
   - Perubahan dibatasi pada Jasa Desain; Kelas Desain tidak diubah.

2. **Satu sumber data proyek publik**
   - Menambahkan `src/lib/jasa-desain/public-schedule.ts`.
   - Kalender umum dan bagian Aktivitas Desain di beranda kini menggunakan query serta kriteria proyek yang sama.
   - Kriteria: status proyek masih aktif, memiliki tanggal mulai dan target selesai, memiliki desainer yang ditugaskan, serta telah memperoleh persetujuan publikasi (`public_calendar_opt_in = true`).
   - Beranda tidak lagi bergantung pada flag lama `show_in_public_activity`, sehingga proyek yang sudah muncul di kalender tidak hilang dari Aktivitas Desain hanya karena flag terpisah.
   - Informasi publik dibatasi pada nama klien, layanan, nama desainer publik, tanggal, estimasi, dan status. Nomor WhatsApp, email, brief, kode proyek, serta invoice tidak diambil.

3. **Aktivitas Desain di beranda**
   - Menampilkan nama klien dalam label berwarna.
   - Menampilkan jenis desain, desainer, tanggal mulai, target selesai, dan status.
   - Bagian aktivitas tidak menampilkan kartu peringatan kosong jika belum ada proyek.
   - Angka proyek berjalan menggunakan jumlah proyek dari sumber data kalender yang sama.

4. **Kalender umum**
   - Nama setiap klien tampil sebagai chip berwarna yang konsisten berdasarkan nama klien.
   - Sel kalender dapat bertambah tinggi mengikuti jumlah proyek pada tanggal tersebut.
   - Nama klien tetap terbaca pada hari lampau; hanya angka tanggal yang dibuat lebih redup.
   - Teks "Belum diatur" dan pesan peringatan kapasitas yang berulang dihilangkan dari sel dan panel rincian.
   - Panel rincian tanggal hanya muncul jika ada kapasitas yang ditetapkan, proyek terjadwal, atau kesalahan pemuatan data.
   - Jika tidak ada kapasitas maupun proyek, area rincian dibiarkan kosong.
   - Warna akhir pekan/non-operasional tetap merah.

### File yang berubah

- `src/lib/jasa-desain/public-schedule.ts` (baru)
- `src/app/api/jasa-desain/calendar/route.ts`
- `src/app/jasa-desain/dashboard-data.ts`
- `src/app/jasa-desain/page.tsx`
- `src/app/jasa-desain/kalender/public-calendar.tsx`
- `src/app/jasa-desain/kalender/public-calendar.module.css`
- `src/app/jasa-desain/workspace-shell.tsx`
- `src/app/jasa-desain/layout.tsx`
- `src/app/jasa-desain/design-typography.css` (baru)
- `src/app/jasa-desain/dashboard.module.css`
- `src/app/jasa-desain/ui/design-feedback-provider.tsx`

### Pemasangan

1. Backup source proyek yang sedang digunakan.
2. Ekstrak ZIP full source, lalu gunakan folder `creative-platform` sebagai source proyek.
3. Pertahankan file `.env.local` milik proyek lama; jangan menggantinya dengan `.env.example`.
4. Jalankan `npm install` bila dependensi belum tersedia.
5. Jalankan `npm run dev` untuk pemeriksaan lokal sebelum deployment.

Patch ZIP hanya berisi file yang berubah dan README ini. Salin dengan mempertahankan struktur folder yang sama.

### Database dan verifikasi

- Tidak ada perubahan skema database dan tidak ada SQL migration baru.
- Persetujuan publikasi klien yang sudah ada tetap dipertahankan. Proyek hanya menampilkan nama klien jika `public_calendar_opt_in` bernilai `true`.
- Pemeriksaan sintaks TypeScript/TSX: 90 file berhasil ditranspilasi tanpa kesalahan sintaks.
- Pemeriksaan CSS: 31 file CSS Jasa Desain berhasil diparse tanpa kesalahan.
- Build Next.js penuh belum dapat dijalankan karena pemasangan dependensi (`npm ci`) mengalami timeout pada lingkungan pemeriksaan ini. Lakukan `npm install` dan `npm run build` di komputer pengembangan sebelum deployment.
