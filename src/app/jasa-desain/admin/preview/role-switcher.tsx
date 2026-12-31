"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, Check, ChevronDown, ChevronRight, Palette, ShieldCheck, UserRound } from "lucide-react";
import { type PreviewKind } from "@/lib/jasa-desain/fixed-preview-routes";

import styles from "./role-switcher.module.css";

type SwitchResult = { success: true; redirectTo: string } | { success: false; message: string };

async function switchDesignRole(role: "admin" | PreviewKind): Promise<SwitchResult> {
  const response = await fetch("/api/jasa-desain/role-switch", {
    method: "POST", headers: { "Content-Type": "application/json" },
    credentials: "same-origin", cache: "no-store", body: JSON.stringify({ role }),
  });
  const result = await response.json() as SwitchResult;
  if (!response.ok || !result.success) {
    return { success: false, message: !result.success ? result.message : "Perpindahan peran gagal." };
  }
  return result;
}

const options = [
  { id: "admin", label: "Admin Jasa Desain", detail: "Akun utama", Icon: ShieldCheck },
  { id: "desainer", label: "Desainer", detail: "Kiki", Icon: Palette },
  { id: "klien", label: "Portal Klien", detail: "Proyek dummy pengujian", Icon: UserRound },
] as const;

export default function RoleSwitcher({ active = "admin", compact = false }: { active?: "admin" | PreviewKind; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const switching = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (root.current && event.target instanceof Node && !root.current.contains(event.target)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", dismiss); document.removeEventListener("keydown", onKey); };
  }, [open]);

  async function selectRole(role: "admin" | PreviewKind) {
    if (role === active || switching.current) return;
    switching.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await switchDesignRole(role);
      if (!result.success) { setError(result.message); return; }
      // A full navigation uses the new auth cookies and clears cached role data.
      window.location.replace(result.redirectTo);
    } catch {
      setError("Gagal berpindah peran. Coba lagi.");
    } finally { switching.current = false; setBusy(false); }
  }

  const title = active === "admin" ? "Admin Jasa Desain" : active === "desainer" ? "Desainer · Kiki" : "Portal Klien";
  return <div ref={root} className={styles.root}>
    <button ref={trigger} type="button" className={`${styles.trigger} ${compact ? styles.compact : ""}`} aria-expanded={open} aria-label="Pindah peran Jasa Desain" disabled={busy} onClick={() => { setOpen(value => !value); setError(""); }}>
      {compact ? <ArrowLeftRight size={18}/> : <><span className={`${styles.dot} ${active === "klien" ? styles.previewDot : ""}`}/><span>{busy ? "Berpindah..." : title}</span><ChevronDown size={13}/></>}
    </button>
    {open && <div className={styles.menu} aria-label="Pindah peran">
      <div className={styles.heading}><strong>Berpindah peran</strong></div>
      {options.map(({ id, label, detail, Icon }) => (
        <button key={id} type="button" disabled={busy || active === id} aria-current={active === id ? "page" : undefined} className={`${styles.option} ${active === id ? styles.selected : ""}`} onClick={() => void selectRole(id)}>
          <span className={styles.optionIcon}><Icon size={16}/></span>
          <span className={styles.optionText}><strong>{label}</strong><small>{detail}</small></span>
          {active === id ? <Check size={15} className={styles.check}/> : <ChevronRight size={14} className={styles.arrow}/>}
        </button>
      ))}
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </div>}
  </div>;
}


/** Same protected endpoint as the menu, so returning removes the switched session. */
export function ReturnToDesignAdmin({ className }: { className?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function goBack() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await switchDesignRole("admin");
      if (result.success) { window.location.replace(result.redirectTo); return; }
      setError(result.message);
    } catch { setError("Belum berhasil kembali ke admin. Coba lagi."); }
    finally { setBusy(false); }
  }
  return <span className={styles.returnWrap}>
    <button type="button" disabled={busy} className={className} onClick={() => void goBack()}>{busy ? "Berpindah..." : "Kembali ke admin"}</button>
    {error && <span role="alert" className={styles.returnError}>{error}</span>}
  </span>;
}
