"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, FolderLock, Info, LoaderCircle, ShieldCheck } from "lucide-react";
import styles from "./project-track-form.module.css";

export default function ProjectTrackForm({ expired }: { expired: boolean }) {
  const [projectCode, setProjectCode] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(expired ? "Sesi akses proyek berakhir. Silakan masukkan kembali data proyek." : "");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/jasa-desain/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectCode, whatsapp }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Data proyek tidak cocok.");
      window.location.assign(payload.redirectTo || "/jasa-desain/proyek");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Tidak dapat mengakses proyek.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.wrap}>
      <Link href="/jasa-desain/layanan" className={styles.back}><ArrowLeft size={15} /> Kembali ke katalog</Link>
      <div className={styles.card}>
        <span className={styles.icon}><FolderLock size={27} /></span>
        <span className={styles.kicker}>PORTAL PROYEK KONSUMEN</span>
        <h1>Lacak pesananmu</h1>
        <p>Masukkan kode proyek yang diberikan admin dan nomor WhatsApp yang digunakan saat memesan. Portal dapat dibuka sebelum pembayaran; pilih DP atau pembayaran penuh di dalam portal.</p>
        <form onSubmit={submit} className={styles.form}>
          <label><span>Kode proyek</span><input value={projectCode} onChange={(e) => setProjectCode(e.target.value.toUpperCase())} required maxLength={40} placeholder="KKD-261210-A1B2C3D4" autoCapitalize="characters" /></label>
          <label><span>Nomor WhatsApp terdaftar</span><input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} required inputMode="tel" placeholder="08xxxxxxxxxx" /></label>
          {error && <div className={styles.error}>{error}</div>}
          <button type="submit" disabled={loading}>{loading ? <><LoaderCircle size={16} className={styles.spin} /> Memeriksa...</> : <>Masuk ke portal proyek <ArrowRight size={16} /></>}</button>
        </form>
        <div className={styles.security}><ShieldCheck size={15} /><span>Akses hanya diberikan jika kode proyek dan nomor WhatsApp cocok. Percobaan akses dibatasi untuk menjaga privasi proyek.</span></div>
        <div className={styles.help}><Info size={14} /><span>Kode proyek aktif setelah admin menyetujui pesanan dan menerbitkan invoice awal. Kamu dapat masuk untuk memilih DP atau pembayaran penuh; pengerjaan dimulai setelah pembayaran diverifikasi admin.</span></div>
      </div>
    </div>
  );
}
