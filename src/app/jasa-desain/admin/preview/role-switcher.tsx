"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, Check, ChevronDown, ChevronRight, Palette, ShieldCheck, UserRound } from "lucide-react";
import { DESIGN_ADMIN, designPreviewPath, type PreviewKind } from "@/lib/jasa-desain/fixed-preview-routes";
import styles from "./role-switcher.module.css";

const options = [
  { id: "admin", href: DESIGN_ADMIN, label: "Admin Jasa Desain", detail: "Akun utama", Icon: ShieldCheck },
  { id: "desainer", href: designPreviewPath("desainer"), label: "Desainer", detail: "Kiki", Icon: Palette },
  { id: "klien", href: designPreviewPath("klien"), label: "Portal Klien", detail: "Proyek dummy pengujian", Icon: UserRound },
] as const;

export default function RoleSwitcher({ active = "admin", compact = false }: { active?: "admin" | PreviewKind; compact?: boolean }) {
  const [open, setOpen] = useState(false);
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

  const title = active === "admin" ? "Admin Jasa Desain" : active === "desainer" ? "Desainer · Kiki" : "Portal Klien";
  return <div ref={root} className={styles.root}>
    <button ref={trigger} type="button" className={`${styles.trigger} ${compact ? styles.compact : ""}`} aria-expanded={open} aria-label="Pindah tampilan Jasa Desain" onClick={() => setOpen(value => !value)}>
      {compact ? <ArrowLeftRight size={18}/> : <><span className={`${styles.dot} ${active !== "admin" ? styles.previewDot : ""}`}/><span>{title}</span><ChevronDown size={13}/></>}
    </button>
    {open && <div className={styles.menu} aria-label="Pindah tampilan">
      <div className={styles.heading}><strong>Berpindah tampilan</strong></div>
      {options.map(({ id, href, label, detail, Icon }) => (
        <Link key={id} prefetch={false} href={href} aria-current={active === id ? "page" : undefined} className={`${styles.option} ${active === id ? styles.selected : ""}`} onClick={() => setOpen(false)}>
          <span className={styles.optionIcon}><Icon size={16}/></span>
          <span className={styles.optionText}><strong>{label}</strong><small>{detail}</small></span>
          {active === id ? <Check size={15} className={styles.check}/> : <ChevronRight size={14} className={styles.arrow}/>}
        </Link>
      ))}
    </div>}
  </div>;
}
