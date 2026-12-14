# Kiki Kreator — Pembaruan Dialog Jasa Desain dan Keterangan Kalender

## Cakupan

Pembaruan ini diterapkan pada modul **Jasa Desain**. Modul Kelas Desain dan proyek Garment Padang tidak diubah agar pemisahan sistem tetap terjaga.

## Perubahan

1. Menambahkan `DesignFeedbackProvider` khusus Jasa Desain.
   - Konfirmasi ditampilkan sebagai modal buatan aplikasi.
   - Informasi berhasil, gagal, dan informasi umum ditampilkan sebagai kartu notifikasi.
   - Dialog dapat ditutup dengan tombol Batal/tutup atau tombol Escape.
2. Mengganti seluruh pemanggilan dialog native browser pada source `src/app/jasa-desain`.
   - `window.confirm`, `window.alert`, dan `window.prompt` tidak lagi digunakan.
   - Konfirmasi mencakup persetujuan preview, persetujuan biaya revisi, penolakan/pembayaran penarikan, dan visibilitas proyek kalender umum.
3. Mempertahankan kontrol persetujuan publik per proyek. Proyek hanya menampilkan nama klien, layanan, dan desainer jika publikasi sudah diizinkan. Informasi kontak, kode proyek, dan invoice tetap tidak ditampilkan.
4. Memperjelas keterangan kapasitas `Belum diatur` pada kalender umum.

## Arti status kapasitas kalender

`Belum diatur` berarti admin belum membuat pengaturan jumlah slot untuk tanggal tersebut pada tabel `design_calendar_capacity`. Kalender belum dapat memastikan apakah tanggal itu masih tersedia, terbatas, atau penuh.

Status ini **berbeda dari jadwal proyek**. Proyek yang sudah dijadwalkan dan diizinkan tampil tetap tercantum pada bagian **Proyek terjadwal**, walaupun kapasitas tanggalnya belum diatur.

Pengaturan dilakukan melalui **Admin Jasa Desain → Kapasitas Kalender**:
- Slot lebih dari 0: tanggal dibuka; status Tersedia/Terbatas mengikuti sisa slot.
- Slot 0: tanggal ditandai Penuh.
- Hari yang bukan hari operasional: ditandai Libur, kecuali admin membuat kapasitas khusus untuk tanggal tersebut.

## Pemeriksaan

- Pemeriksaan sintaks TypeScript/TSX untuk seluruh file TS/TSX yang diubah: lulus.
- Pemindaian source `src/app/jasa-desain` untuk pemanggilan native `window.alert`, `window.confirm`, `window.prompt`, `globalThis.alert`, `globalThis.confirm`, dan `globalThis.prompt`: tidak ditemukan.
- Build Next.js penuh belum dijalankan pada lingkungan penyusunan karena dependensi `node_modules` tidak tersedia. Jalankan `npm install`, kemudian `npm run lint` dan `npm run build` pada lingkungan proyek sebelum deploy.
