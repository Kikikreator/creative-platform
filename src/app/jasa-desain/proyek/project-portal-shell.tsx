"use client";

import Image from "next/image";
import Link from "next/link";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, House, LogOut, MessageSquare, Wallet } from "lucide-react";
import type { ProjectPortalData } from "@/lib/jasa-desain/project-portal-data";
import RoleSwitcher, { ReturnToDesignAdmin } from "../admin/preview/role-switcher";
import { withDummyStage, type DummyStage } from "@/lib/jasa-desain/dummy-portal-data";
import styles from "./project-portal-shell.module.css";
import TestimonialForm from "./testimonial-form";
import { getTestimonialGate } from "@/lib/jasa-desain/testimonial-gate";

const ProjectPortalContext = createContext<(ProjectPortalData & { previewMode: boolean; portalBase: string; portalLink: (href: string) => string }) | null>(null);

export function useProjectPortal() {
  const value = useContext(ProjectPortalContext);
  if (!value) throw new Error("ProjectPortalContext harus digunakan di dalam ProjectPortalShell.");
  return value;
}

const navigation = [
  { href: "/jasa-desain/proyek", label: "Ringkasan", icon: House },
  { href: "/jasa-desain/proyek/pembayaran", label: "Pembayaran", icon: Wallet },
  { href: "/jasa-desain/proyek/jadwal", label: "Jadwal & progres", icon: CalendarDays },
] as const;

export default function ProjectPortalShell({ data, children, previewBase, previewStage }: { data: ProjectPortalData; children: ReactNode; previewBase?: string; previewStage?: DummyStage }) {
  const previewMode = Boolean(previewBase);
  const portalBase = previewBase ?? "/jasa-desain/proyek";
  const portalLink = (href: string) => withDummyStage(href, previewMode ? previewStage : undefined);
  const pathname = usePathname();
  const router = useRouter();
  const [submittedProjectId, setSubmittedProjectId] = useState<string | null>(null);
  const [dismissedProjectId, setDismissedProjectId] = useState<string | null>(null);
  const [requiredProjectId, setRequiredProjectId] = useState<string | null>(null);
  const { testimonialStatus, ratingRequired, showRatingPopup } = getTestimonialGate({
    projectStatus: data.project.status,
    testimonialStatus: data.testimonialStatus,
    lookupFailed: data.testimonialLookupFailed,
    previewMode,
    previouslyRequired: requiredProjectId === data.project.id,
    submittedLocally: submittedProjectId === data.project.id,
    dismissedLocally: dismissedProjectId === data.project.id,
  });
  useEffect(() => {
    if (ratingRequired && !data.testimonialLookupFailed && requiredProjectId !== data.project.id) {
      setRequiredProjectId(data.project.id);
    }
  }, [ratingRequired, data.testimonialLookupFailed, requiredProjectId, data.project.id]);
  const pendingUpdate = data.invoices.some(item => item.status === "proof_submitted")
    || ["waiting_dp_payment","revision","scheduled","in_progress","waiting_customer_review","waiting_final_payment","waiting_final_delivery","on_hold"].includes(data.project.status)
    || (data.project.status === "completed" && !testimonialStatus);
  // Detect the admin's final-delivery confirmation quickly while the portal is open.
  const refreshInterval = ["waiting_final_payment", "waiting_final_delivery", "completed"].includes(data.project.status) ? 5000 : 30000;
  useEffect(() => {
    if (previewMode || !pendingUpdate) return;
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    const timer = window.setInterval(refresh, refreshInterval);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [pendingUpdate, router, previewMode, refreshInterval]);
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    if (previewMode || loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/jasa-desain/logout", { method: "POST" });
    } finally {
      window.location.assign("/jasa-desain/lacak");
    }
  }

  function isActive(href: string) {
    return href === portalBase
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);
  }

  const hasFinalInvoice = data.invoices.some((invoice) => invoice.invoice_type === "final" && invoice.status !== "void");
  const paymentNeedsAction = data.invoices.filter((invoice) => ["unpaid", "rejected"].includes(invoice.status)).length
    + (data.project.status === "waiting_final_payment" && !hasFinalInvoice ? 1 : 0);
  const portalNavigation = navigation.map((item) => ({
    ...item,
    href: item.href.replace("/jasa-desain/proyek", portalBase),
    badgeCount: item.href.endsWith("/pembayaran") ? paymentNeedsAction : 0,
  }));

  return (
    <ProjectPortalContext.Provider value={{ ...data, testimonialStatus, previewMode, portalBase, portalLink }}>
      <div className={styles.portal}>
        <aside className={styles.sidebar}>
          <Link href={portalLink(portalBase)} className={styles.brand}>
            <Image src="/logo_brand.png" alt="Kiki Kreator" width={42} height={42} priority />
            <span><strong>Kiki Kreator</strong><small>Portal Klien</small></span>
          </Link>

          <div className={styles.projectIdentity}>
            <strong>{data.project.service_name_snapshot}</strong>
            <small>{data.project.project_code}</small>
          </div>

          <nav className={styles.navigation} aria-label="Navigasi portal klien">
            {[...portalNavigation, ...(data.project.status === "completed" ? [{ href: `${portalBase}/testimoni`, label: "Rating & testimoni", icon: MessageSquare, badgeCount: 0 }] : [])].map(({ href, label, icon: Icon, badgeCount }) => (
              <Link key={href} href={portalLink(href)} aria-current={isActive(href) ? "page" : undefined} className={`${styles.navLink} ${isActive(href) ? styles.navActive : ""}`}>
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
              {previewMode ? <RoleSwitcher active="klien"/> : <span className={styles.securePill}><i /> Akses privat</span>}
              {previewMode ? <ReturnToDesignAdmin className={styles.topLogout}/> : <button type="button" onClick={logout} disabled={loggingOut} className={styles.topLogout}>
                <LogOut size={15} /> {loggingOut ? "Keluar..." : "Keluar"}
              </button>}
            </div>
          </header>

          <div className={styles.mobileHeader}>
            <Link href={portalLink(portalBase)} className={styles.mobileBrand}>
              <Image src="/logo_brand.png" alt="Kiki Kreator" width={35} height={35} priority />
              <span><strong>Kiki Kreator</strong><small>Portal Klien</small></span>
            </Link>
            {previewMode ? <RoleSwitcher active="klien" compact/> : <button type="button" onClick={logout} disabled={loggingOut} className={styles.mobileLogout} aria-label="Keluar dari portal">
              <LogOut size={17} />
            </button>}
          </div>

          <div className={styles.mobileProjectCode}>{data.project.project_code} · {data.project.customer_name}</div>
          <div className={styles.content}>{previewMode && <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"><span><strong>Mode pengujian · Proyek dummy</strong> — Data simulasi, bukan transaksi pelanggan</span><ReturnToDesignAdmin className="font-semibold underline"/></div>}{children}</div>

          <nav className={styles.mobileNavigation} aria-label="Navigasi portal klien">
            {[...portalNavigation, ...(data.project.status === "completed" ? [{ href: `${portalBase}/testimoni`, label: "Rating & testimoni", icon: MessageSquare, badgeCount: 0 }] : [])].map(({ href, label, icon: Icon, badgeCount }) => (
              <Link key={href} href={portalLink(href)} aria-current={isActive(href) ? "page" : undefined} className={isActive(href) ? styles.mobileNavActive : ""}>
                <span className={styles.mobileNavIcon}><Icon size={17} strokeWidth={1.9} />{badgeCount > 0 && <i className={styles.mobileNotificationBadge}>{badgeCount > 9 ? "9+" : badgeCount}</i>}</span>
                <span>{label === "Jadwal & progres" ? "Jadwal" : label === "Rating & testimoni" ? "Rating" : label}</span>
              </Link>
            ))}
          </nav>
        </main>
      </div>
      {showRatingPopup && <TestimonialForm
        key={data.project.id}
        modal
        required
        customerName={data.project.customer_name}
        customerCity={data.project.customer_city}
        serviceName={data.project.service_name_snapshot}
        onSubmitted={() => {
          setSubmittedProjectId(data.project.id);
          router.refresh();
        }}
        onClose={() => {
          if (submittedProjectId !== data.project.id) return;
          // Even if the server refresh is still in flight, the confirmed submission
          // is sufficient to close this instance. A fresh visit reads the DB again.
          setDismissedProjectId(data.project.id);
          router.refresh();
        }}
      />}
    </ProjectPortalContext.Provider>
  );
}
