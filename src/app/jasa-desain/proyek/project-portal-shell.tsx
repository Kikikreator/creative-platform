"use client";

import Image from "next/image";
import Link from "next/link";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, FileText, FolderOpen, House, LogOut, MessageSquare, Wallet } from "lucide-react";
import type { ProjectPortalData } from "@/lib/jasa-desain/project-portal-data";
import styles from "./project-portal-shell.module.css";

const ProjectPortalContext = createContext<ProjectPortalData | null>(null);

export function useProjectPortal() {
  const value = useContext(ProjectPortalContext);
  if (!value) throw new Error("ProjectPortalContext harus digunakan di dalam ProjectPortalShell.");
  return value;
}

const navigation = [
  { href: "/jasa-desain/proyek", label: "Ringkasan", icon: House },
  { href: "/jasa-desain/proyek/pembayaran", label: "Pembayaran", icon: Wallet },
  { href: "/jasa-desain/proyek/jadwal", label: "Jadwal & progres", icon: CalendarDays },
  { href: "/jasa-desain/proyek/desain", label: "Desain & Revisi", icon: FolderOpen },
] as const;

export default function ProjectPortalShell({ data, children }: { data: ProjectPortalData; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const pendingUpdate = data.invoices.some(item => item.status === "proof_submitted")
    || ["revision","scheduled","in_progress","waiting_final_delivery"].includes(data.project.status);
  useEffect(() => {
    if (!pendingUpdate) return;
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus",refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus",refresh); };
  }, [pendingUpdate,router]);
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/jasa-desain/logout", { method: "POST" });
    } finally {
      window.location.assign("/jasa-desain/lacak");
    }
  }

  function isActive(href: string) {
    return href === "/jasa-desain/proyek"
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);
  }

  const previewNeedsReview = data.project.status === "waiting_customer_review" || data.revisions.some(revision => revision.status === "awaiting_payment_approval") ? 1 : 0;
  const hasFinalInvoice = data.invoices.some((invoice) => invoice.invoice_type === "final" && invoice.status !== "void");
  const paymentNeedsAction = data.invoices.filter((invoice) => ["unpaid", "rejected"].includes(invoice.status)).length
    + (data.project.status === "waiting_final_payment" && !hasFinalInvoice ? 1 : 0);
  const portalNavigation = navigation.map((item) => ({
    ...item,
    badgeCount: item.href.endsWith("/pembayaran") ? paymentNeedsAction : item.href.endsWith("/desain") ? previewNeedsReview : 0,
  }));

  return (
    <ProjectPortalContext.Provider value={data}>
      <div className={styles.portal}>
        <aside className={styles.sidebar}>
          <Link href="/jasa-desain/proyek" className={styles.brand}>
            <Image src="/logo_brand.png" alt="Kiki Kreator" width={42} height={42} priority />
            <span><strong>Kiki Kreator</strong><small>Portal Klien</small></span>
          </Link>

          <div className={styles.projectIdentity}>
            <strong>{data.project.service_name_snapshot}</strong>
            <small>{data.project.project_code}</small>
          </div>

          <nav className={styles.navigation} aria-label="Navigasi portal klien">
            {[...portalNavigation, ...(data.project.status === "completed" ? [{ href: "/jasa-desain/proyek/testimoni", label: "Rating & testimoni", icon: MessageSquare, badgeCount: 0 }] : [])].map(({ href, label, icon: Icon, badgeCount }) => (
              <Link key={href} href={href} aria-current={isActive(href) ? "page" : undefined} className={`${styles.navLink} ${isActive(href) ? styles.navActive : ""}`}>
                <Icon size={18} strokeWidth={1.8} />
                <span>{label}</span>
                {badgeCount > 0 && <span className={styles.notificationBadge} aria-label={`${badgeCount} informasi baru`}>{badgeCount > 99 ? "99+" : badgeCount}</span>}
              </Link>
            ))}
          </nav>

          <div className={styles.sidebarBottom}>
            <div className={styles.privacyNote}>Jangan bagikan kode proyek dan nomor WhatsApp kepada pihak lain.</div>
          </div>
        </aside>

        <main className={styles.main}>
          <header className={styles.topbar}>
            <div className={styles.breadcrumb}><strong>{data.project.project_code}</strong></div>
            <div className={styles.topbarRight}>
              <span className={styles.customerName}>{data.project.customer_name}</span>
              <span className={styles.securePill}><i /> Akses privat</span>
              <button type="button" onClick={logout} disabled={loggingOut} className={styles.topLogout}>
                <LogOut size={15} /> {loggingOut ? "Keluar..." : "Keluar"}
              </button>
            </div>
          </header>

          <div className={styles.mobileHeader}>
            <Link href="/jasa-desain/proyek" className={styles.mobileBrand}>
              <Image src="/logo_brand.png" alt="Kiki Kreator" width={35} height={35} priority />
              <span><strong>Kiki Kreator</strong><small>Portal Klien</small></span>
            </Link>
            <button type="button" onClick={logout} disabled={loggingOut} className={styles.mobileLogout} aria-label="Keluar dari portal">
              <LogOut size={17} />
            </button>
          </div>

          <div className={styles.mobileProjectCode}>{data.project.project_code} · {data.project.customer_name}</div>
          <div className={styles.content}>{children}</div>

          <nav className={styles.mobileNavigation} aria-label="Navigasi portal klien">
            {[...portalNavigation, ...(data.project.status === "completed" ? [{ href: "/jasa-desain/proyek/testimoni", label: "Rating & testimoni", icon: MessageSquare, badgeCount: 0 }] : [])].map(({ href, label, icon: Icon, badgeCount }) => (
              <Link key={href} href={href} aria-current={isActive(href) ? "page" : undefined} className={isActive(href) ? styles.mobileNavActive : ""}>
                <span className={styles.mobileNavIcon}><Icon size={17} strokeWidth={1.9} />{badgeCount > 0 && <i className={styles.mobileNotificationBadge}>{badgeCount > 9 ? "9+" : badgeCount}</i>}</span>
                <span>{label === "Jadwal & progres" ? "Jadwal" : label === "Desain & Revisi" ? "Desain" : label === "Rating & testimoni" ? "Rating" : label}</span>
              </Link>
            ))}
          </nav>
        </main>
      </div>
    </ProjectPortalContext.Provider>
  );
}
