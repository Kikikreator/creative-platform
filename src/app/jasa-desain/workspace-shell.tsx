"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { getDesignAdminPendingCounts, type DesignAdminPendingCounts } from "./admin/notifications";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  FileText,
  Grid2X2,
  GraduationCap,
  Home,
  LayoutGrid,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  SearchCheck,
  Settings2,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { createDesignBrowserClient } from "@/lib/jasa-desain/auth-client";
import { createClient } from "@/lib/supabase/client";
import RoleSwitcher, { ReturnToDesignAdmin } from "./admin/preview/role-switcher";
import { canSwitchDesignRole } from "./admin/preview/actions";
import { DESIGN_ADMIN, parseDesignPreviewPath } from "@/lib/jasa-desain/fixed-preview-routes";
import styles from "./workspace-shell.module.css";

type Props = { children: ReactNode };

// Own vertical wheel input inside the navigation, including at either
// scroll boundary. A native non-passive listener can cancel page scrolling.
function bindSidebarWheel(sidebar: HTMLElement) {
  const handleWheel = (event: WheelEvent) => {
    if (event.ctrlKey || event.metaKey || event.deltaY === 0 || !event.cancelable) return;
    event.preventDefault();
    event.stopPropagation();
    const scale = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? sidebar.clientHeight : 1;
    sidebar.scrollTop += event.deltaY * scale;
  };
  sidebar.addEventListener("wheel", handleWheel, { passive: false });
  return () => sidebar.removeEventListener("wheel", handleWheel);
}


function currentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function withMonth(href: string, month: string) {
  return `${href}?bulan=${encodeURIComponent(month)}`;
}

function SidebarNavigation({ onNavigate, monthFilterValue, collapsed = false, adminCounts }: { onNavigate?: () => void; monthFilterValue: string; collapsed?: boolean; adminCounts: DesignAdminPendingCounts }) {
  const pathname = usePathname();
  const isHome = pathname === "/jasa-desain";
  const isServices = pathname.startsWith("/jasa-desain/layanan");
  const isCustom = pathname === "/jasa-desain/desain-custom" || pathname.startsWith("/jasa-desain/desain-custom/");
  const isTestimonials = pathname.startsWith("/jasa-desain/testimoni");
  const preview = parseDesignPreviewPath(pathname);
  const isAdminRoute = pathname.startsWith("/jasa-desain/admin") && !preview;
  const isDesignerRoute = pathname.startsWith("/jasa-desain/desainer") || preview?.kind === "desainer";
  const designerBase = preview?.kind === "desainer" ? preview.basePath : "/jasa-desain/desainer";

  if (isAdminRoute) {
    const adminLinks = [
      ["/jasa-desain/admin", "Dashboard", Home, pathname === "/jasa-desain/admin", null],
      ["/jasa-desain/admin/pesanan", "Permintaan pesanan", ClipboardList, pathname.startsWith("/jasa-desain/admin/pesanan"), "requests"],
      ["/jasa-desain/admin/proyek", "Proyek", Grid2X2, pathname.startsWith("/jasa-desain/admin/proyek"), null],
      ["/jasa-desain/admin/hasil-desain", "Hasil & revisi", FileText, pathname.startsWith("/jasa-desain/admin/hasil-desain") || pathname.startsWith("/jasa-desain/admin/revisi"), "designs"],
      ["/jasa-desain/admin/invoice", "Verifikasi pembayaran", FileText, pathname.startsWith("/jasa-desain/admin/invoice"), "payments"],
      ["/jasa-desain/admin/pendapatan", "Pendapatan", FileText, pathname.startsWith("/jasa-desain/admin/pendapatan"), null],
      ["/jasa-desain/admin/analisis", "Analisis", Grid2X2, pathname.startsWith("/jasa-desain/admin/analisis"), null],
      ["/jasa-desain/admin/testimoni", "Rating & testimoni", MessageSquare, pathname.startsWith("/jasa-desain/admin/testimoni"), "testimonials"],
      ["/jasa-desain/admin/katalog", "Kelola katalog & harga", Settings2, pathname.startsWith("/jasa-desain/admin/katalog"), null],
      ["/jasa-desain/admin/kalender", "Kapasitas kalender", CalendarDays, pathname.startsWith("/jasa-desain/admin/kalender"), null],
      ["/jasa-desain/admin/tim", "Tim desainer", Users, pathname.startsWith("/jasa-desain/admin/tim"), null],
      ["/jasa-desain/admin/pengaturan", "Pengaturan", Settings2, pathname.startsWith("/jasa-desain/admin/pengaturan"), null],
    ] as const;
    return <div className={styles.navGroup}>
      <Link href="/admin" prefetch={false} onClick={onNavigate} title="Buka Admin Kelas Desain" aria-label="Buka Admin Kelas Desain" className={styles.navLink}>
        <GraduationCap size={18} strokeWidth={1.9}/><span>Admin Kelas Desain</span>
      </Link>
      {!collapsed && <span className={styles.navLabel}>PENGELOLAAN JASA DESAIN</span>}
      {adminLinks.map(([href, label, Icon, active, countKey]) => {
        const count = countKey ? adminCounts[countKey] : 0;
        return <Link key={href} href={withMonth(href, monthFilterValue)} onClick={onNavigate} title={collapsed ? `${label}${count ? ` · ${count} perlu ditangani` : ""}` : undefined} className={`${styles.navLink} ${active ? styles.navActive : ""}`}>
          <Icon size={18} strokeWidth={1.9}/><span>{label}</span>{active && <span className={styles.activeDot}/>}
          {count > 0 && <span className={styles.notificationBadge} aria-label={`${count} perlu ditangani`}>{count > 99 ? "99+" : count}</span>}
        </Link>;
      })}
    </div>;
  }

  if (isDesignerRoute) {
    const designerLinks = [
      [withMonth(`${designerBase}/kalender`, monthFilterValue), "Kalender pekerjaan", CalendarDays],
      [withMonth(`${designerBase}`, monthFilterValue), "Tugas saya", ClipboardList],
      [withMonth(`${designerBase}/pengiriman`, monthFilterValue), "Pengiriman desain", FileText],
      [withMonth(`${designerBase}/revisi`, monthFilterValue), "Revisi klien", MessageSquare],
      [withMonth(`${designerBase}/pendapatan`, monthFilterValue), "Pendapatan", FileText],
    ] as const;
    return <div className={styles.navGroup}>
      <span className={styles.navLabel}>WORKSPACE DESAINER</span>
      {designerLinks.map(([href, label, Icon]) => {
        const baseHref = href.split("?")[0];
        const active = baseHref === designerBase ? pathname === baseHref : pathname === baseHref || pathname.startsWith(`${baseHref}/`);
        return <Link key={baseHref} href={href} onClick={onNavigate} className={`${styles.navLink} ${active ? styles.navActive : ""}`}><Icon size={18}/><span>{label}</span>{active && <span className={styles.activeDot}/>}</Link>;
      })}
    </div>;
  }

  return <div className={styles.navGroup}>
    <span className={styles.navLabel}>PEMESANAN</span>
    <Link href="/jasa-desain" onClick={onNavigate} className={`${styles.navLink} ${isHome ? styles.navActive : ""}`}><Home size={18} strokeWidth={1.9}/><span>Beranda</span>{isHome && <span className={styles.activeDot}/>}</Link>
    <Link href="/jasa-desain/layanan" onClick={onNavigate} className={`${styles.navLink} ${isServices ? styles.navActive : ""}`}><Grid2X2 size={18} strokeWidth={1.9}/><span>Semua layanan</span>{isServices && <span className={styles.activeDot}/>}</Link>
    <Link href="/jasa-desain/desain-custom" onClick={onNavigate} aria-current={isCustom ? "page" : undefined} className={`${styles.navLink} ${isCustom ? styles.navActive : ""}`}><Sparkles size={18} strokeWidth={1.9}/><span>Desain custom</span>{isCustom && <span className={styles.activeDot}/>}</Link>
    <Link href="/jasa-desain/kalender" onClick={onNavigate} className={`${styles.navLink} ${pathname.startsWith("/jasa-desain/kalender") ? styles.navActive : ""}`}><CalendarDays size={18} strokeWidth={1.9}/><span>Kalender umum</span></Link>
    <Link href="/jasa-desain/lacak" onClick={onNavigate} className={`${styles.navLink} ${pathname.startsWith("/jasa-desain/lacak") || pathname.startsWith("/jasa-desain/proyek") ? styles.navActive : ""}`}><SearchCheck size={18} strokeWidth={1.9}/><span>Lacak pesanan</span></Link>
    <Link href="/jasa-desain/testimoni" onClick={onNavigate} className={`${styles.navLink} ${isTestimonials ? styles.navActive : ""}`}><MessageSquare size={18} strokeWidth={1.9}/><span>Testimoni</span></Link>
  </div>;
}

function MonthFilterSync({ pathname, onMonthChange }: { pathname: string; onMonthChange: (month: string) => void }) {
  const searchParams = useSearchParams();
  const monthFromUrl = searchParams.get("bulan");

  useEffect(() => {
    onMonthChange(monthFromUrl || currentMonthKey());
  }, [pathname, monthFromUrl, onMonthChange]);

  return null;
}

function SignOutButton({ adminRoute }: { adminRoute: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function signOut() {
    if (busy) return;
    setBusy(true);
    setError("");
    if (!adminRoute) {
      // Preserve the existing, independent designer logout.
      try {
        const supabase = createDesignBrowserClient();
        await supabase.auth.signOut({ scope: "local" });
      } finally {
        window.location.assign("/jasa-desain/login");
      }
      return;
    }
    try {
      const supabase = createClient();
      const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
      if (signOutError) throw signOutError;
      // Both admin workspaces use this session.
      window.location.replace("/login?logged_out=1");
    } catch {
      setError("Belum berhasil keluar. Coba lagi.");
      setBusy(false);
    }
  }
  return <div className="relative">
    <button type="button" onClick={signOut} disabled={busy} className={styles.signOutButton}><LogOut size={14}/>{busy ? "Keluar..." : "Keluar"}</button>
    {error && <p role="alert" className="absolute right-0 top-full z-50 mt-2 w-44 rounded-lg bg-rose-50 p-2 text-xs text-rose-700 shadow">{error}</p>}
  </div>;
}

export default function JasaDesainWorkspaceShell({ children }: Props) {
  const sidebarRef = useRef<HTMLElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileMonthOpen, setMobileMonthOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [monthFilterValue, setMonthFilterValue] = useState(currentMonthKey);
  const [adminCounts, setAdminCounts] = useState<DesignAdminPendingCounts>({ requests: 0, revisions: 0, designs: 0, payments: 0, testimonials: 0 });
  const pathname = usePathname();
  const router = useRouter();
  const isCustom = pathname === "/jasa-desain/desain-custom" || pathname.startsWith("/jasa-desain/desain-custom/");
  const isTestimonials = pathname.startsWith("/jasa-desain/testimoni");
  const preview = parseDesignPreviewPath(pathname);
  const isAdminRoute = pathname.startsWith("/jasa-desain/admin") && !preview;
  const realDesignerRoute = /^\/jasa-desain\/desainer(?:\/|$)/.test(pathname);
  const [ownerCanSwitch, setOwnerCanSwitch] = useState(false);

  useEffect(() => {
    const sidebar = sidebarRef.current;
    const drawer = drawerRef.current;
    const detachSidebar = sidebar ? bindSidebarWheel(sidebar) : null;
    const detachDrawer = drawer ? bindSidebarWheel(drawer) : null;
    return () => {
      detachSidebar?.();
      detachDrawer?.();
    };
  }, [pathname, mobileOpen]);


  useEffect(() => {
    let live = true;
    setOwnerCanSwitch(false);
    if (realDesignerRoute) {
      void canSwitchDesignRole().then(allowed => {
        if (live) setOwnerCanSwitch(allowed);
      }).catch(() => {});
    }
    return () => { live = false; };
  }, [realDesignerRoute]);

  const switchedDesigner = realDesignerRoute && ownerCanSwitch;
  const showRoleSwitcher = isAdminRoute || switchedDesigner;

  useEffect(() => {
    setSidebarCollapsed(window.localStorage.getItem("kiki-jasa-design-sidebar-collapsed") === "1");
  }, []);

  useEffect(() => {
    setMobileMonthOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isAdminRoute) return;
    let active = true;
    const refresh = async () => {
      try {
        const counts = await getDesignAdminPendingCounts();
        if (active) setAdminCounts(counts);
      } catch (error) {
        console.error("Gagal memuat badge konfirmasi admin Jasa Desain:", error);
      }
    };
    void refresh();
    const interval = window.setInterval(() => void refresh(), 30000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [isAdminRoute]);

  function toggleSidebar() {
    setSidebarCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem("kiki-jasa-design-sidebar-collapsed", next ? "1" : "0");
      return next;
    });
  }

  function changeMonth(value: string) {
    setMonthFilterValue(value);
    setMobileMonthOpen(false);
    const params = new URLSearchParams(window.location.search);
    params.set("bulan", value);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  const monthOptions = Array.from({ length: 49 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() + 12 - index);
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const label = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(date);
    return { value, label };
  });
  if (pathname === "/jasa-desain/login" || pathname === "/jasa-desain/aktivasi-akun" || pathname.startsWith("/jasa-desain/proyek") || preview?.kind === "klien") return <>{children}</>;

  const isDesignerRoute = pathname.startsWith("/jasa-desain/desainer") || preview?.kind === "desainer";
  const designerBase = preview?.kind === "desainer" ? preview.basePath : "/jasa-desain/desainer";
  const isPrivateRoute = isAdminRoute || isDesignerRoute;
  const supportsMonthFilter =
    pathname === "/jasa-desain/admin" ||
    pathname.startsWith("/jasa-desain/admin/pesanan") ||
    pathname.startsWith("/jasa-desain/admin/pendapatan") ||
    pathname.startsWith("/jasa-desain/admin/analisis") ||
    pathname.startsWith("/jasa-desain/admin/proyek") ||
    pathname.startsWith("/jasa-desain/admin/hasil-desain") ||
    pathname.startsWith("/jasa-desain/admin/revisi") ||
    isDesignerRoute;
  const pageTitle = (() => {
    if (pathname.startsWith("/jasa-desain/admin/pesanan")) return "Permintaan pesanan";
    if (pathname.startsWith("/jasa-desain/admin/proyek")) return "Proyek";
    if (pathname.startsWith("/jasa-desain/admin/hasil-desain") || pathname.startsWith("/jasa-desain/admin/revisi")) return "Hasil & revisi";
    if (pathname.startsWith("/jasa-desain/admin/invoice")) return "Verifikasi pembayaran";
    if (pathname.startsWith("/jasa-desain/admin/pendapatan")) return "Pendapatan";
    if (pathname.startsWith("/jasa-desain/admin/analisis")) return "Analisis";
    if (pathname.startsWith("/jasa-desain/admin/testimoni")) return "Rating & testimoni";
    if (pathname.startsWith("/jasa-desain/admin/tim")) return "Tim desainer";
    if (pathname.startsWith("/jasa-desain/admin/kalender")) return "Kapasitas kalender";
    if (pathname.startsWith("/jasa-desain/admin/pengaturan")) return "Pengaturan layanan";
    if (pathname.startsWith("/jasa-desain/admin/katalog")) return "Katalog & harga";
    if (pathname === "/jasa-desain/admin") return "Dashboard";
    if (pathname.startsWith(`${designerBase}/pendapatan`)) return "Pendapatan desainer";
    if (pathname.startsWith(`${designerBase}/kalender`)) return "Kalender pekerjaan";
    if (pathname.startsWith(`${designerBase}/revisi`)) return "Revisi klien";
    if (pathname.startsWith(`${designerBase}/pengiriman`)) return "Pengiriman desain";
    if (pathname === designerBase) return "Tugas saya";
    if (isDesignerRoute) return "Workspace desainer";
    if (pathname === "/jasa-desain/layanan") return "Semua layanan";
    if (pathname.startsWith("/jasa-desain/layanan/")) return "Detail layanan";
    if (isCustom) return "Desain custom";
    if (pathname.startsWith("/jasa-desain/pesan")) return "Pemesanan";
    if (pathname.startsWith("/jasa-desain/kalender")) return "Kalender umum";
    if (pathname.startsWith("/jasa-desain/lacak")) return "Lacak pesanan";
    if (pathname.startsWith("/jasa-desain/testimoni")) return "Testimoni klien";
    if (pathname.startsWith("/jasa-desain/proyek")) return "Portal proyek";
    if (pathname === "/jasa-desain") return "Beranda";
    return "Jasa Desain";
  })();

  return (
    <div className={`${styles.workspace} jasa-design-workspace ${sidebarCollapsed ? styles.sidebarCollapsed : ""}`}>
      <Suspense fallback={null}>
        <MonthFilterSync pathname={pathname} onMonthChange={setMonthFilterValue} />
      </Suspense>
      <aside ref={sidebarRef} className={styles.sidebar} tabIndex={0} aria-label="Navigasi Jasa Desain">
        <Link href={isPrivateRoute ? (isAdminRoute ? DESIGN_ADMIN : designerBase) : "/jasa-desain/login"} className={styles.brand}>
          <Image src="/logo_brand.png" alt="Kiki Kreator" width={42} height={42} priority />
          <span><strong>Kiki Kreator</strong><small>{isAdminRoute ? "Admin Jasa Desain" : isDesignerRoute ? "Tim Desain" : "Jasa Desain"}</small></span>
        </Link>
        <SidebarNavigation monthFilterValue={monthFilterValue} collapsed={sidebarCollapsed} adminCounts={adminCounts} />
        <div className={styles.sidebarBottom}>
          <Link href="/jasa-desain" className={styles.backPlatform}>
            <span className={styles.backIcon}><LayoutGrid size={16}/></span>
            <span>{isPrivateRoute ? "Lihat halaman publik" : "Kembali ke Kiki Kreator"}</span>
            <ArrowUpRight size={14}/>
          </Link>
        </div>
      </aside>

      <div className={styles.main}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <button type="button" className={styles.sidebarToggle} onClick={toggleSidebar} aria-label={sidebarCollapsed ? "Perluas sidebar" : "Ciutkan sidebar"} aria-expanded={!sidebarCollapsed} title={sidebarCollapsed ? "Perluas sidebar" : "Ciutkan sidebar"}>{sidebarCollapsed ? <PanelLeftOpen size={18}/> : <PanelLeftClose size={18}/>}</button>
            <div className={styles.breadcrumb}><span>Kiki Kreator</span><ChevronRight size={14}/><strong>{pageTitle}</strong></div>
          </div>
          <div className={styles.topbarRight}>
            {supportsMonthFilter && <label className={styles.monthFilter}><span>Periode</span><select value={monthFilterValue} onChange={(event) => changeMonth(event.target.value)}><option value="all">Semua periode</option>{monthOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select></label>}
            {showRoleSwitcher ? <RoleSwitcher active={switchedDesigner ? "desainer" : "admin"}/> : <span className={styles.workspacePill}><span/>{isDesignerRoute ? "Tim Desain" : "Jasa Desain"}</span>}
            {switchedDesigner ? <ReturnToDesignAdmin className={styles.signOutButton}/> : isPrivateRoute && <SignOutButton adminRoute={isAdminRoute}/>}
          </div>
        </header>

        <header className={styles.mobileHeader}>
          <Link href={isPrivateRoute ? (isAdminRoute ? DESIGN_ADMIN : designerBase) : "/jasa-desain/login"} className={styles.mobileBrand}>
            <Image src="/logo_brand.png" alt="" width={34} height={34}/>
            <span><strong>Kiki Kreator</strong><small>{isAdminRoute ? "Admin Jasa Desain" : isDesignerRoute ? "Tim Desain" : "Jasa Desain"}</small></span>
          </Link>
          <div className={styles.mobileHeaderActions}>
            {showRoleSwitcher && <RoleSwitcher active={switchedDesigner ? "desainer" : "admin"} compact/>}
            {supportsMonthFilter && <div className={styles.mobileMonthControl}>
              <button
                type="button"
                className={styles.mobileMonthButton}
                onClick={() => setMobileMonthOpen((open) => !open)}
                aria-label="Pilih bulan"
                aria-expanded={mobileMonthOpen}
                aria-controls="mobile-month-popover"
                title="Filter bulan"
              >
                <CalendarDays size={19}/>
              </button>
              {mobileMonthOpen && <div className={styles.mobileMonthPopover} id="mobile-month-popover">
                <label htmlFor="mobile-month-select">Periode</label>
                <select id="mobile-month-select" value={monthFilterValue} onChange={(event) => changeMonth(event.target.value)}>
                  <option value="all">Semua periode</option>
                  {monthOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
                </select>
              </div>}
            </div>}
            <button type="button" className={styles.mobileMenuButton} onClick={() => { setMobileMonthOpen(false); setMobileOpen(true); }} aria-label="Buka menu" aria-expanded={mobileOpen}><Menu size={21}/></button>
          </div>
        </header>

        <main className={`${styles.content} ${isAdminRoute ? styles.adminContent : ""}`}>{children}</main>
      </div>

      {mobileOpen && (
        <div className={styles.mobileOverlay} role="presentation" onClick={() => setMobileOpen(false)}>
          <aside ref={drawerRef} className={styles.mobileDrawer} role="dialog" aria-modal="true" aria-label="Menu Jasa Desain" onClick={(event) => event.stopPropagation()}>
            <div className={styles.drawerTop}>
              <Link href={isPrivateRoute ? (isAdminRoute ? DESIGN_ADMIN : designerBase) : "/jasa-desain/login"} className={styles.brand} onClick={() => setMobileOpen(false)}>
                <Image src="/logo_brand.png" alt="Kiki Kreator" width={39} height={39}/>
                <span><strong>Kiki Kreator</strong><small>{isAdminRoute ? "Admin Jasa Desain" : isDesignerRoute ? "Tim Desain" : "Jasa Desain"}</small></span>
              </Link>
              <button type="button" className={styles.closeDrawer} onClick={() => setMobileOpen(false)} aria-label="Tutup menu"><X size={20}/></button>
            </div>
            <SidebarNavigation onNavigate={() => setMobileOpen(false)} monthFilterValue={monthFilterValue} adminCounts={adminCounts}/>
            <div className={styles.drawerBottom}>
              <Link href="/jasa-desain" onClick={() => setMobileOpen(false)}>
                {isPrivateRoute ? "Lihat halaman publik" : "Kembali ke Kiki Kreator"}
                <ArrowUpRight size={14}/>
              </Link>
              {switchedDesigner ? <ReturnToDesignAdmin className={styles.signOutButton}/> : isPrivateRoute && <SignOutButton adminRoute={isAdminRoute}/>}
            </div>
          </aside>
        </div>
      )}

      {!isPrivateRoute && <nav className={styles.mobileBottomNav} aria-label="Navigasi bawah">
        <Link href="/jasa-desain" className={pathname === "/jasa-desain" ? styles.mobileNavActive : ""}><Home size={19}/><span>Beranda</span></Link>
        <Link href="/jasa-desain/layanan" className={pathname.startsWith("/jasa-desain/layanan") ? styles.mobileNavActive : ""}><Grid2X2 size={19}/><span>Layanan</span></Link>
        <Link href="/jasa-desain/desain-custom" aria-current={isCustom ? "page" : undefined} className={isCustom ? styles.mobileNavActive : ""}><Sparkles size={19}/><span>Custom</span></Link>
        <Link href="/jasa-desain/kalender" className={pathname.startsWith("/jasa-desain/kalender") ? styles.mobileNavActive : ""}><CalendarDays size={19}/><span>Jadwal</span></Link>
        <Link href="/jasa-desain/lacak" className={pathname.startsWith("/jasa-desain/lacak") || pathname.startsWith("/jasa-desain/proyek") ? styles.mobileNavActive : ""}><SearchCheck size={19}/><span>Lacak</span></Link>
        <Link href="/jasa-desain/testimoni" className={isTestimonials ? styles.mobileNavActive : ""}><MessageSquare size={18}/><span>Testimoni</span></Link>
      </nav>}
    </div>
  );
}
