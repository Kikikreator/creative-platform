# Perbaikan CSS Module Kiki Kreator

## Penyebab
Konfigurasi Turbopack `rules["*.css"]` meneruskan semua file CSS, termasuk
`*.module.css`, ke loader `@tailwindcss/turbopack`. Pada konfigurasi project
ini, hal tersebut menyebabkan CSS Module seperti `home.module.css` tidak
diterapkan.

## File yang disediakan
- `next.config.ts`: menghapus aturan loader CSS khusus agar Turbopack memakai
  dukungan CSS/CSS Modules bawaan Next.js.
- `postcss.config.mjs`: memproses Tailwind CSS v4 melalui plugin PostCSS resmi.

## Langkah pemasangan
1. Cadangkan `next.config.ts` yang sekarang.
2. Salin `next.config.ts` dari ZIP ini ke folder utama project, menggantikan
   file lama.
3. Salin `postcss.config.mjs` ke folder utama project (sejajar dengan
   `package.json`).
4. Buka terminal pada folder utama project, lalu jalankan:

   npm install -D @tailwindcss/postcss@4.3.5

5. Hentikan server development dengan Ctrl+C.
6. Hapus cache Next.js:

   Remove-Item -Recurse -Force .next -ErrorAction SilentlyContinue

7. Jalankan kembali:

   npm run dev

8. Buka http://localhost:3000 lalu lakukan hard refresh dengan Ctrl+Shift+R.

`globals.css`, `layout.tsx`, `page.tsx`, dan `home.module.css` tidak perlu
diubah untuk perbaikan ini. Jangan mengganti seluruh folder project.
