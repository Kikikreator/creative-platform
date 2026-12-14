# Kiki Kreator — Perbaikan Login Portal Proyek Konsumen

## Gejala
Portal menampilkan pesan: "Data proyek belum dapat diperiksa. Silakan coba kembali." setelah konsumen memasukkan kode proyek dan nomor WhatsApp.

## Perbaikan
- Endpoint `POST /api/jasa-desain/track` sekarang hanya membaca kolom inti `id`, `project_code`, dan `whatsapp_number` dari `design_orders`.
- Lookup tidak lagi bergantung pada kolom `whatsapp_normalized`, yang mungkin belum ada pada skema database Supabase lama.
- Nomor WhatsApp yang diinput dan nomor yang tercetak/tersimpan pada pesanan dinormalisasi saat dibandingkan. Format 08..., 8..., +62..., dan 0062... dapat dicocokkan.
- Pembuatan Supabase service-role client dipindahkan ke dalam blok `try`, agar konfigurasi server yang belum lengkap menghasilkan respons JSON terkontrol.
- Log server mencatat kode dan detail error Supabase untuk memudahkan diagnosis tanpa membocorkan detail database ke konsumen.

## Pemasangan
1. Backup source code saat ini.
2. Ekstrak ZIP penuh dan gunakan folder `creative-platform` sebagai source terbaru, atau salin file patch ke path yang sama.
3. Pastikan environment server memiliki `NEXT_PUBLIC_SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` (atau `SUPABASE_SECRET_KEY`). Jangan gunakan service-role key pada variabel `NEXT_PUBLIC_*`.
4. Restart server lokal/deploy ulang.
5. Uji di `/jasa-desain/lacak` dengan kode proyek dan WhatsApp yang tercetak pada invoice.

## Database
Perubahan ini tidak memerlukan migration SQL tambahan. Tabel `design_project_access_sessions` tetap diperlukan untuk membuat sesi portal; jika tabel itu belum ada, endpoint akan mengembalikan pesan berbeda: "Akses proyek belum dapat dibuat".

## Pemeriksaan
- TypeScript syntax transpilation untuk endpoint: lulus.
- Normalisasi nomor 08..., +62..., 0062..., dan 8...: menghasilkan nomor kanonis yang sama.
- Build Next.js dan koneksi Supabase langsung belum diuji pada lingkungan ini.
