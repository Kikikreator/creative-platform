"use server";

// Compatibility with any stale browser bundle from the previous preview patch.
// Never enumerate real designers, customers or projects.
export async function getDesignPreviewTargets() {
  return { targets: [], error: "Daftar akun tidak lagi tersedia. Muat ulang untuk menggunakan pilihan tetap." };
}
