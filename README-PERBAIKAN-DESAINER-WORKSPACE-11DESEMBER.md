# Perbaikan Workspace Desainer — Kiki Kreator Jasa Desain

Tanggal: 11 Desember 2026

## Perubahan

1. **Pendapatan desainer**
   - Tombol `Ajukan penarikan` selalu dapat diklik.
   - Jika saldo belum mencapai minimum Rp10.000, modal menjelaskan kondisi saldo tersedia dan alasan pendapatan masih ditahan.
   - Aturan finansial server/database tetap: fee baru dapat ditarik setelah proyek selesai, file final diserahkan, dan seluruh tagihan lunas.
   - Form pengajuan hanya tampil ketika saldo tersedia memenuhi minimum.

2. **Kalender pekerjaan**
   - Header hari dipisahkan dari grid tanggal agar ukurannya tidak ikut berubah.
   - Ukuran normal tanggal: 94px desktop, 82px tablet, 70px mobile.
   - Sel tanggal bertambah tinggi sesuai jumlah nama klien yang harus ditampilkan; nama klien tidak lagi dipotong menjadi dua.
   - Hari non-operasional tetap diberi warna merah.

3. **Tugas, revisi, dan pengiriman desainer**
   - Daftar proyek diubah menjadi satu kartu horizontal penuh.
   - Bagian kiri menampilkan nama klien, jenis desain, dan status.
   - Bagian kanan menampilkan kontrol progres dan status pekerjaan.
   - Klik nama/area identitas proyek untuk membuka modal detail lengkap.
   - Progres tersimpan otomatis ketika selesai diedit (field kehilangan fokus/Enter); status tersimpan otomatis saat pilihan berubah.
   - Tombol `Simpan progres` dihilangkan.
   - Brief PDF, rincian brief, catatan revisi, dan pengiriman preview/final tetap tersedia. Pada halaman Pengiriman Desain, form unggah berada di modal detail proyek.

4. **Standar topbar Jasa Desain**
   - Ukuran teks pilihan periode disamakan dengan label Periode (11px), termasuk tampilan mobile.
   - Tombol Keluar menggunakan ukuran teks ringkas yang konsisten pada desktop dan mobile.

## File yang berubah

- `src/app/jasa-desain/desainer/pendapatan/earnings-panel.tsx`
- `src/app/jasa-desain/desainer/designer-workspace.tsx`
- `src/app/jasa-desain/desainer/designer-workspace.module.css`
- `src/app/jasa-desain/desainer/designer-calendar.tsx`
- `src/app/jasa-desain/desainer/designer-calendar.module.css`
- `src/app/jasa-desain/workspace-shell.tsx`
- `src/app/jasa-desain/workspace-shell.module.css`

Tidak ada perubahan SQL/migration.

## Pemasangan

- Untuk paket full source, backup proyek lokal terlebih dahulu lalu ganti source dengan isi folder `creative-platform`.
- Untuk patch, ekstrak folder `patch` ke root proyek dan izinkan file yang sama ditimpa.
- Pertahankan `.env.local` dan kredensial lokal yang sudah digunakan.
- Tidak perlu menjalankan migration database untuk patch ini.
- Setelah dependensi tersedia, jalankan `npm ci`, kemudian `npm run build`.

## Pemeriksaan

- Transpilasi sintaks TypeScript/TSX untuk empat file TSX yang berubah: lulus.
- Pemeriksaan pasangan kurung CSS untuk tiga file CSS yang berubah: lulus.
- Build Next.js penuh belum dapat diverifikasi dalam sesi ini karena `npm ci` mengalami timeout saat mengunduh dependensi. Karena itu, lakukan `npm run build` setelah instalasi dependensi berhasil di lingkungan proyek.
