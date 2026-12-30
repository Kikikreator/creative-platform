"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, LockKeyhole, UserRound, Palette, ShieldCheck } from "lucide-react";
import styles from "./login.module.css";
import { designAdminDestination } from "@/lib/jasa-desain/admin-destination";

type Props = { nextPath: string; reason: string };

function destinationFor(role: string, nextPath: string) {
  if (role === "admin") {
    return nextPath.startsWith("/jasa-desain/admin/") ? nextPath : "/jasa-desain/admin";
  }
  if (role === "designer") {
    return nextPath === "/jasa-desain/desainer" ? nextPath : "/jasa-desain/desainer";
  }
  return "/jasa-desain/login";
}

export default function DesignLoginForm({ nextPath, reason }: Props) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/jasa-desain/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      const result = await response.json() as { success?: boolean; role?: string; message?: string };
      if (!response.ok || !result.success || !result.role) {
        setError(result.message || "Username/email atau password tidak sesuai.");
        return;
      }

      const destination = destinationFor(result.role, nextPath);
      router.replace(destination);
      router.refresh();
    } catch {
      setError("Login belum berhasil. Periksa koneksi dan konfigurasi Supabase.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <div className={styles.brandPanel}>
          <div className={styles.brand}>
            <Image src="/logo_brand.png" alt="Kiki Kreator" width={46} height={46} priority />
            <div><strong>Kiki Kreator</strong><span>DESIGN SERVICE</span></div>
          </div>
          <div className={styles.brandMessage}>
            <span className={styles.eyebrow}>RUANG KERJA INTERNAL</span>
            <h1>Kelola pekerjaan. Wujudkan desain terbaik.</h1>
            <p>Akses khusus untuk admin dan tim desainer Kiki Kreator.</p>
          </div>
          <div className={styles.brandFoot}><ShieldCheck size={15} /> Akses terbatas dan terverifikasi</div>
        </div>

        <div className={styles.formPanel}>
          <div className={styles.formHeading}>
            <span className={styles.icon}><Palette size={20} /></span>
            <span className={styles.eyebrow}>JASA DESAIN</span>
            <h2>Masuk ke ruang kerja</h2>
            <p>Desainer masuk menggunakan username atau email dan password dari admin.</p>
          </div>

          {reason === "role-check-failed" && <div className={styles.notice}>Hak akses tidak dapat diverifikasi. Silakan masuk kembali.</div>}
          {reason === "staff-not-assigned" && <div className={styles.notice}>Akun belum ditetapkan sebagai admin atau desainer Jasa Desain.</div>}
          {reason === "invitation-expired" && <div className={styles.notice}>Tautan undangan tidak berlaku atau sudah kedaluwarsa. Hubungi admin untuk meminta undangan baru.</div>}
          {reason === "invitation-invalid" && <div className={styles.notice}>Tautan undangan tidak lengkap. Buka kembali tautan dari email undangan.</div>}
          {reason === "staff-inactive" && <div className={styles.notice}>Akun Jasa Desain sedang dinonaktifkan. Hubungi admin.</div>}
          {error && <div className={styles.error} role="alert">{error}</div>}

          <form onSubmit={submit} className={styles.form}>
            <label>
              <span>Username atau email</span>
              <div className={styles.inputWrap}><UserRound size={17} /><input type="text" autoComplete="username" required value={identifier} onChange={(event) => setIdentifier(event.target.value)} placeholder="Masukkan username atau email" /></div>
            </label>
            <label>
              <span>Password</span>
              <div className={styles.inputWrap}><LockKeyhole size={17} /><input type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Masukkan password" /><button type="button" className={styles.passwordToggle} onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
            </label>
            <button className={styles.submit} type="submit" disabled={busy}>{busy ? "Memeriksa akun..." : "Masuk ke Jasa Desain"}<ArrowRight size={17} /></button>
          </form>
          <div className={styles.footer}><Link href={`/login?next=${encodeURIComponent(designAdminDestination(nextPath) ?? "/jasa-desain/admin")}`}>Masuk sebagai admin Kiki Creator Class <ArrowRight size={13} aria-hidden="true" /></Link><Link href="/jasa-desain">Kembali ke halaman jasa desain</Link></div>
        </div>
      </section>
    </main>
  );
}
