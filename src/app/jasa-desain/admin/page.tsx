import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight, ArrowUpRight, CalendarClock, CheckCircle2, ChevronRight,
  ClipboardList, Clock3, CreditCard, FileCheck2, Layers3, MessageSquareText,
  Wallet, type LucideIcon,
} from "lucide-react";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { getDesignPeriod, periodDateKey, sumMoney } from "@/lib/jasa-desain/admin-period";
import { formatIDR } from "../catalog-data";
import { BarChart } from "./visuals";
import styles from "./dashboard.module.css";

export const metadata = { title: "Dashboard Jasa Desain | Admin Kiki Kreator" };
type Props = { searchParams: Promise<{ bulan?: string }> };

const PENDING_REQUESTS = ["submitted", "reviewed", "accepted"];
// Projects after the initial payment stage, not yet confirmed complete.
const ACTIVE_PROJECTS = [
  "scheduled", "in_progress", "waiting_customer_review", "revision",
  "waiting_final_payment", "waiting_final_delivery", "on_hold",
];

const requestStatusLabels: Record<string, string> = {
  submitted: "Menunggu ditinjau",
  reviewed: "Sudah ditinjau",
  accepted: "Disetujui",
  converted: "Menjadi proyek",
  rejected: "Ditolak",
  cancelled: "Dibatalkan",
};

const projectStatusLabels: Record<string, string> = {
  waiting_dp_payment: "Menunggu pembayaran awal",
  scheduled: "Terjadwal",
  in_progress: "Dikerjakan",
  waiting_customer_review: "Menunggu review klien",
  revision: "Dalam revisi",
  waiting_final_payment: "Menunggu pelunasan",
  waiting_final_delivery: "Siap pengiriman final",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  on_hold: "Ditunda",
};

type CountResult = { count: number | null; error: { message: string } | null };
function countLabel(result: CountResult): number | "—" {
  return result.error || result.count == null ? "—" : result.count;
}

/** Page through report rows so the Supabase response cap cannot undercount
 * money received or the number of requests shown in the chart. */
type ReportPage<T> = {
  data: T[] | null;
  count: number | null;
  error: { message: string } | null;
};
async function readReport<T>(query: (from: number, to: number) => PromiseLike<ReportPage<T>>) {
  const pageSize = 500;
  const rows: T[] = [];
  let offset = 0;
  try {
    while (true) {
      const result = await query(offset, offset + pageSize - 1);
      if (result.error) return { rows: [] as T[], error: result.error.message };
      const page = result.data ?? [];
      rows.push(...page);
      offset += page.length;
      // Every report query requests count: "exact". Without the count,
      // a truncated response must not look like a complete financial total.
      if (result.count == null) return { rows: [] as T[], error: "Jumlah data laporan tidak tersedia." };
      if (offset >= result.count) return { rows, error: null };
      if (page.length === 0) return { rows: [] as T[], error: "Laporan belum dimuat secara lengkap." };
    }
  } catch {
    return { rows: [] as T[], error: "Laporan belum dapat dimuat. Coba muat ulang." };
  }
}

function shortDate(value: string | null) {
  if (!value) return "Belum ditentukan";
  const date = new Date(value.length === 10 ? `${value}T12:00:00+07:00` : value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Jakarta",
  }).format(date);
}

function activityDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta",
  }).format(date);
}

function monthLabel(key: string) {
  return new Intl.DateTimeFormat("id-ID", {
    month: "short", year: "2-digit", timeZone: "Asia/Jakarta",
  }).format(new Date(`${key}-15T12:00:00+07:00`));
}

function dateDistance(target: string, today: string) {
  return Math.round((Date.parse(`${target.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
}

function phaseTone(status: string) {
  if (status === "completed" || status === "waiting_final_delivery" || status === "accepted") return "green";
  if (status === "revision") return "purple";
  if (status === "scheduled" || status === "in_progress" || status === "reviewed") return "blue";
  if (status === "on_hold") return "neutral";
  return "amber";
}

function Stat({ label, value, note, icon: Icon, tone, href }: {
  label: string; value: number | "—"; note: string; icon: LucideIcon;
  tone: "amber" | "blue" | "purple" | "green"; href: string;
}) {
  return <Link href={href} className={styles.statCard} data-tone={tone} data-jd-type-exception>
    <div className={styles.statTop}>
      <span className={styles.statLabel} data-jd-type-exception>{label}</span>
      <span className={styles.statIcon} aria-hidden="true"><Icon size={19} strokeWidth={1.8}/></span>
    </div>
    <strong className={styles.statValue} data-jd-type-exception>{value}</strong>
    <div className={styles.statBottom}><span data-jd-type-exception>{note}</span><ChevronRight size={15} aria-hidden="true"/></div>
  </Link>;
}

function PanelLink({ href, children }: { href: string; children: string }) {
  return <Link href={href} className={styles.panelLink} data-jd-type-exception>{children}<ArrowUpRight size={14} aria-hidden="true"/></Link>;
}

function StatusBadge({ status, request = false }: { status: string; request?: boolean }) {
  const label = (request ? requestStatusLabels : projectStatusLabels)[status] ?? status.replaceAll("_", " ");
  return <span className={styles.statusBadge} data-tone={phaseTone(status)} data-jd-type-exception>
    <i aria-hidden="true"/>{label}
  </span>;
}

function EmptyState({ icon: Icon, title, message }: { icon: LucideIcon; title: string; message: string }) {
  return <div className={styles.emptyState}>
    <div className={styles.emptyIcon}><Icon size={22} strokeWidth={1.7}/></div>
    <strong>{title}</strong><span data-jd-type-exception>{message}</span>
  </div>;
}

type RequestHistory = { id: string; status: string; customer_name: string; service_name_snapshot: string; created_at: string };
type PaidInvoice = { id: string; amount: number | string; verified_at: string | null };
type Earning = { id: string; platform_amount: number | string; designer_amount: number | string; created_at: string };

export default async function DesignAdminHomePage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const period = getDesignPeriod(params.bulan);
  const context = await getDesignAdminContext();
  if (!context) redirect("/jasa-desain/login?next=%2Fjasa-desain%2Fadmin");

  const supabase = context.supabase;
  const db = createServiceRoleClient();
  const today = periodDateKey(new Date().toISOString());
  const allPeriod = period.key === "all";
  const requestsHref = "/jasa-desain/admin/pesanan?bulan=all";
  const projectsHref = "/jasa-desain/admin/proyek?bulan=all";
  const incomeHref = `/jasa-desain/admin/pendapatan?bulan=${period.key}`;
  const completedHref = `/jasa-desain/admin/proyek?bulan=${period.key}`;

  // Live counts and worklists are intentionally NOT filtered by order-created
  // month. Pending work from previous months still needs attention.
  let completedQuery = db.from("design_orders").select("id", { count: "exact", head: true }).eq("status", "completed");
  let orderActivityQuery = supabase.from("design_orders").select("id,project_code,customer_name,service_name_snapshot,status,updated_at")
    .order("updated_at", { ascending: false }).limit(20);
  let eventQuery = supabase.from("design_project_events").select("id,project_id,event_type,title,description,event_date")
    .order("event_date", { ascending: false }).limit(80);
  if (period.from && period.to) {
    completedQuery = completedQuery.gte("completed_at", period.from).lt("completed_at", period.to);
    orderActivityQuery = orderActivityQuery.gte("updated_at", period.from).lt("updated_at", period.to);
    eventQuery = eventQuery.gte("event_date", period.from).lt("event_date", period.to);
  }

  const [
    pendingCount, dpCount, activeCount, completedCount, revisionCount,
    proofCount, revisionPaymentCount, overdueCount, finalCount,
    queueResult, deadlineResult, requestReport, invoiceReport, earningReport,
    orderActivityResult, eventsResult,
  ] = await Promise.all([
    db.from("design_order_requests").select("id", { count: "exact", head: true }).in("status", PENDING_REQUESTS),
    db.from("design_orders").select("id", { count: "exact", head: true }).eq("status", "waiting_dp_payment"),
    db.from("design_orders").select("id", { count: "exact", head: true }).in("status", ACTIVE_PROJECTS),
    completedQuery,
    db.from("design_orders").select("id", { count: "exact", head: true }).eq("status", "revision"),
    db.from("design_invoices").select("id", { count: "exact", head: true }).eq("status", "proof_submitted"),
    db.from("design_orders").select("id", { count: "exact", head: true }).in("status", ["scheduled","in_progress","revision","on_hold","waiting_customer_review"]).gte("progress_percent", 100).is("final_acc_confirmed_at", null),
    db.from("design_orders").select("id", { count: "exact", head: true }).in("status", ACTIVE_PROJECTS).lt("target_completion_date", today),
    db.from("design_orders").select("id", { count: "exact", head: true }).eq("status", "waiting_final_delivery"),
    db.from("design_order_requests").select("id,customer_name,service_name_snapshot,package_name_snapshot,status,created_at")
      .in("status", PENDING_REQUESTS).order("created_at", { ascending: true }).order("id").limit(6),
    db.from("design_orders").select("id,project_code,customer_name,service_name_snapshot,status,progress_percent,target_completion_date")
      .in("status", ACTIVE_PROJECTS).not("target_completion_date", "is", null)
      .order("target_completion_date", { ascending: true }).order("created_at", { ascending: true }).limit(8),
    readReport<RequestHistory>((from, to) => {
      let query = supabase.from("design_order_requests").select("id,status,customer_name,service_name_snapshot,created_at", { count: "exact" })
        .order("created_at", { ascending: false }).order("id");
      if (period.from && period.to) query = query.gte("created_at", period.from).lt("created_at", period.to);
      return query.range(from, to);
    }),
    readReport<PaidInvoice>((from, to) => {
      // Same definition as the Pendapatan page: only paid/verified invoices
      // with verification date in the report period, never unpaid quotations.
      let query = supabase.from("design_invoices").select("id,amount,verified_at", { count: "exact" })
        .eq("status", "paid").order("verified_at", { ascending: false }).order("id");
      if (period.from && period.to) query = query.gte("verified_at", period.from).lt("verified_at", period.to);
      return query.range(from, to);
    }),
    readReport<Earning>((from, to) => {
      // Retain the existing earnings accounting and period filter.
      let query = supabase.from("design_designer_earnings").select("id,platform_amount,designer_amount,created_at", { count: "exact" })
        .order("created_at", { ascending: false }).order("id");
      if (period.from && period.to) query = query.gte("created_at", period.from).lt("created_at", period.to);
      return query.range(from, to);
    }),
    orderActivityQuery, eventQuery,
  ]);

  const pendingRequests = countLabel(pendingCount);
  const waitingDp = countLabel(dpCount);
  const inProgress = countLabel(activeCount);
  const completed = countLabel(completedCount);
  const revisions = countLabel(revisionCount);
  const requests = requestReport.rows;
  const invoices = invoiceReport.rows;
  const earnings = earningReport.rows;
  const received = invoiceReport.error ? "—" : formatIDR(sumMoney(invoices, item => item.amount));
  const platformShare = earningReport.error ? "—" : formatIDR(sumMoney(earnings, item => item.platform_amount));
  const designerShare = earningReport.error ? "—" : formatIDR(sumMoney(earnings, item => item.designer_amount));

  const queue = queueResult.data ?? [];
  const deadlines = deadlineResult.data ?? [];
  const tasks = [
    { label: "Verifikasi pembayaran", description: "Bukti baru dari klien", count: countLabel(proofCount), href: "/jasa-desain/admin/invoice", Icon: CreditCard },
    { label: "Perlu konfirmasi ACC", description: "Progres 100% · tindak lanjut WhatsApp", count: countLabel(revisionPaymentCount), href: projectsHref, Icon: MessageSquareText },
    { label: "Tenggat terlewati", description: "Proyek belum selesai", count: countLabel(overdueCount), href: projectsHref, Icon: CalendarClock },
    { label: "Siap pengiriman final", description: "Menunggu konfirmasi admin", count: countLabel(finalCount), href: projectsHref, Icon: FileCheck2 },
  ];

  const buckets = new Map<string, number>();
  const trend: { label: string; value: number }[] = [];
  if (!requestReport.error) {
    if (allPeriod) {
      requests.forEach(item => {
        const key = periodDateKey(item.created_at).slice(0, 7);
        buckets.set(key, (buckets.get(key) ?? 0) + 1);
      });
      // Eight consecutive calendar months, including months with no requests.
      const [year, month] = today.slice(0, 7).split("-").map(Number);
      for (let offset = 7; offset >= 0; offset--) {
        const date = new Date(Date.UTC(year, month - 1 - offset, 15));
        const key = date.toISOString().slice(0, 7);
        trend.push({ label: monthLabel(key), value: buckets.get(key) ?? 0 });
      }
    } else {
      const [year, month] = period.key.split("-").map(Number);
      const daysInMonth = new Date(year, month, 0).getDate();
      requests.forEach(item => {
        const day = Number(periodDateKey(item.created_at).slice(8, 10));
        const key = String(Math.floor((day - 1) / 7) * 7 + 1);
        buckets.set(key, (buckets.get(key) ?? 0) + 1);
      });
      for (let start = 1; start <= daysInMonth; start += 7) {
        trend.push({ label: `${String(start).padStart(2, "0")}–${String(Math.min(start + 6, daysInMonth)).padStart(2, "0")}`, value: buckets.get(String(start)) ?? 0 });
      }
    }
  }

  const orders = orderActivityResult.data ?? [];
  const events = eventsResult.data ?? [];
  const paymentPlanNoise = /memilih pembayaran|tagihan awal diperbarui|payment.?plan/i;
  const latestEventByProject = new Map<string, (typeof events)[number]>();
  events.filter(event => !paymentPlanNoise.test(`${event.title} ${event.description} ${event.event_type}`)).forEach(event => {
    if (!latestEventByProject.has(event.project_id)) latestEventByProject.set(event.project_id, event);
  });
  const activities = [
    ...orders.map(order => {
      const event = latestEventByProject.get(order.id);
      if (event && new Date(event.event_date).getTime() >= new Date(order.updated_at).getTime()) {
        return { id: `event-${event.id}`, title: event.title, detail: `${order.customer_name} · ${order.project_code}`, date: event.event_date, type: "event" };
      }
      return {
        id: `order-${order.id}`, title: projectStatusLabels[order.status] ?? order.status.replaceAll("_", " "),
        detail: `${order.customer_name} · ${order.service_name_snapshot}`, date: order.updated_at, type: "order",
      };
    }),
    ...requests.filter(request => request.status !== "converted").slice(0, 12).map(request => ({
      id: `request-${request.id}`, title: requestStatusLabels[request.status] ?? request.status.replaceAll("_", " "),
      detail: `${request.customer_name} · ${request.service_name_snapshot}`, date: request.created_at, type: "request",
    })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);

  const queryErrors = [
    pendingCount, dpCount, activeCount, completedCount, revisionCount,
    proofCount, revisionPaymentCount, overdueCount, finalCount,
  ].some(result => result.error || result.count == null) || [
    queueResult.error, deadlineResult.error, orderActivityResult.error, eventsResult.error,
    requestReport.error, invoiceReport.error, earningReport.error,
  ].some(Boolean);

  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <div>
          <h1 data-jd-type-exception>Dashboard Jasa Desain</h1>
          <p data-jd-type-exception>Operasional terkini <span aria-hidden="true">·</span> Laporan {period.label}</p>
        </div>
        <Link href={requestsHref} className={styles.primaryLink} data-jd-type-exception>
          Kelola pesanan <ArrowUpRight size={16} aria-hidden="true"/>
        </Link>
      </header>

      {queryErrors && <p role="alert" className={styles.error}>Sebagian data belum dapat dimuat. Nilai yang tidak tersedia ditandai dengan —. Coba muat ulang halaman.</p>}

      <section className={styles.statGrid} aria-label="Alur operasional jasa desain">
        <Stat label="Antrean masuk" value={pendingRequests} note="Permintaan belum jadi proyek" icon={ClipboardList} tone="amber" href={requestsHref}/>
        <Stat label="Menunggu pembayaran" value={waitingDp} note="Pembayaran awal belum lunas" icon={Clock3} tone="purple" href={projectsHref}/>
        <Stat label="Proyek aktif" value={inProgress} note={revisions === "—" ? "Proyek setelah pembayaran awal" : `${revisions} dalam tahap revisi`} icon={Layers3} tone="blue" href={projectsHref}/>
        <Stat label="Proyek selesai" value={completed} note={allPeriod ? "Semua proyek selesai" : `Selesai pada ${period.label}`} icon={CheckCircle2} tone="green" href={completedHref}/>
      </section>

      <section className={styles.revenuePanel} aria-label="Ringkasan pemasukan">
        <div className={styles.revenueMain}>
          <div className={styles.revenueTitle}><span className={styles.revenueIcon}><Wallet size={19} strokeWidth={1.8}/></span><span data-jd-type-exception>Pemasukan terverifikasi</span></div>
          <strong className={styles.revenueValue} data-jd-type-exception>{received}</strong>
          <div className={styles.revenueMeta} data-jd-type-exception>{period.label}<span aria-hidden="true">·</span>{invoiceReport.error ? "Jumlah transaksi tidak tersedia" : `${invoices.length} pembayaran`}</div>
          <Link href={incomeHref} className={styles.revenueLink} data-jd-type-exception>Lihat pendapatan <ArrowRight size={15}/></Link>
        </div>
        <div className={styles.revenueRight}>
          <span className={styles.revenueBreakdownLabel} data-jd-type-exception>Pembagian pendapatan tercatat</span>
          <div className={styles.revenueBreakdown}>
            <div><span data-jd-type-exception>Bagian pengelola</span><strong data-jd-type-exception>{platformShare}</strong></div>
            <div><span data-jd-type-exception>Fee desainer</span><strong data-jd-type-exception>{designerShare}</strong></div>
          </div>
        </div>
      </section>

      <div className={styles.workGrid}>
        <section className={styles.panel} aria-label="Antrean pesanan klien">
          <div className={styles.panelHead}>
            <div><h2 data-jd-type-exception>Antrean pesanan</h2><p data-jd-type-exception>Permintaan terlama yang masih perlu diproses.</p></div>
            <PanelLink href={requestsHref}>Lihat semua</PanelLink>
          </div>
          {queueResult.error ? <EmptyState icon={ClipboardList} title="Antrean belum tersedia" message="Coba muat ulang untuk melihat permintaan klien."/>
            : queue.length ? <>
              <div className={styles.tableScroll} role="region" aria-label="Tabel antrean pesanan" tabIndex={0}>
                <table className={`${styles.dataTable} ${styles.queueTable}`} aria-label="Antrean pesanan tertua">
                  <thead><tr><th scope="col" data-jd-type-exception>Masuk</th><th scope="col" data-jd-type-exception>Klien &amp; layanan</th><th scope="col" data-jd-type-exception>Status</th></tr></thead>
                  <tbody>{queue.map(item => <tr key={item.id}>
                    <td className={styles.tableDate}><time dateTime={item.created_at}>{shortDate(item.created_at)}</time></td>
                    <td><div className={styles.tableIdentity}><strong>{item.customer_name}</strong><span data-jd-type-exception>{item.service_name_snapshot}{item.package_name_snapshot ? ` · ${item.package_name_snapshot}` : ""}</span></div></td>
                    <td><StatusBadge status={item.status} request/></td>
                  </tr>)}</tbody>
                </table>
              </div>
              {typeof pendingRequests === "number" && pendingRequests > queue.length && <div className={styles.tableFooter}>Menampilkan {queue.length} dari {pendingRequests} antrean aktif</div>}
            </> : <EmptyState icon={ClipboardList} title="Tidak ada antrean pesanan" message="Permintaan baru dari klien akan muncul di sini."/>}
        </section>

        <section className={styles.panel} aria-label="Tindak lanjut operasional">
          <div className={styles.panelHead}><div><h2 data-jd-type-exception>Perlu tindak lanjut</h2><p data-jd-type-exception>Prioritas admin dari semua periode.</p></div><span className={styles.quickIcon}><Clock3 size={17}/></span></div>
          <div className={styles.taskList}>{tasks.map(({ label, description, count, href, Icon }) => (
            <Link key={label} href={href} className={styles.taskRow} data-jd-type-exception>
              <span className={styles.taskIcon}><Icon size={17} strokeWidth={1.8}/></span>
              <div className={styles.taskCopy}><strong>{label}</strong><span data-jd-type-exception>{description}</span></div>
              <span className={styles.taskCount} data-alert={typeof count === "number" && count > 0} data-jd-type-exception>{count}</span>
              <ChevronRight size={14} className={styles.taskArrow} aria-hidden="true"/>
            </Link>
          ))}</div>
        </section>
      </div>

      <section className={styles.panel} aria-label="Tenggat proyek">
        <div className={styles.panelHead}>
          <div><h2 data-jd-type-exception>Tenggat waktu terdekat</h2><p data-jd-type-exception>Proyek aktif dengan target selesai, diurutkan dari yang paling mendesak.</p></div>
          <PanelLink href={projectsHref}>Lihat semua proyek</PanelLink>
        </div>
        {deadlineResult.error ? <EmptyState icon={CalendarClock} title="Tenggat belum tersedia" message="Coba muat ulang untuk melihat jadwal proyek."/>
          : deadlines.length ? <div className={styles.tableScroll} role="region" aria-label="Tabel tenggat proyek" tabIndex={0}>
            <table className={`${styles.dataTable} ${styles.deadlineTable}`} aria-label="Tenggat proyek aktif">
              <thead><tr><th scope="col" data-jd-type-exception>Tenggat</th><th scope="col" data-jd-type-exception>Klien &amp; proyek</th><th scope="col" data-jd-type-exception>Progres</th><th scope="col" data-jd-type-exception>Status</th></tr></thead>
              <tbody>{deadlines.map(item => {
                const remaining = dateDistance(item.target_completion_date ?? "", today);
                const progress = ["waiting_final_payment", "waiting_final_delivery"].includes(item.status) ? 100 : Math.max(0, Math.min(100, Number(item.progress_percent) || 0));
                return <tr key={item.id}>
                  <td><div className={styles.tableDateGroup}>
                    <time dateTime={item.target_completion_date ?? undefined} className={styles.tableDate}>{shortDate(item.target_completion_date)}</time>
                    {Number.isFinite(remaining) && remaining <= 3 && <span className={styles.deadlineFlag} data-late={remaining < 0} data-jd-type-exception>{remaining < 0 ? `Lewat ${Math.abs(remaining)} hari` : remaining === 0 ? "Hari ini" : `${remaining} hari lagi`}</span>}
                  </div></td>
                  <td><div className={styles.tableIdentity}><strong>{item.customer_name}</strong><span data-jd-type-exception>{item.service_name_snapshot} · {item.project_code}</span></div></td>
                  <td><div className={styles.tableProgress}><div className={styles.progressTrack} role="progressbar" aria-label={`Progres ${item.customer_name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><i style={{ width: `${progress}%` }}/></div><strong>{progress}%</strong></div></td>
                  <td><StatusBadge status={item.status}/></td>
                </tr>;
              })}</tbody>
            </table>
          </div> : <EmptyState icon={CalendarClock} title="Belum ada tenggat proyek" message="Target penyelesaian proyek aktif akan ditampilkan di sini."/>}
      </section>

      <div className={styles.insightGrid}>
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <div><h2 data-jd-type-exception>Tren permintaan</h2><p data-jd-type-exception>{allPeriod ? "8 bulan kalender terakhir" : `Permintaan masuk pada ${period.label}`}</p></div>
            <PanelLink href={`/jasa-desain/admin/analisis?bulan=${period.key}`}>Analisis</PanelLink>
          </div>
          {requestReport.error ? <EmptyState icon={Layers3} title="Grafik belum tersedia" message="Coba muat ulang laporan."/>
            : <div className={styles.chartBody}><BarChart data={trend} valueLabel="Jumlah permintaan desain berdasarkan periode"/></div>}
        </section>
        <section className={styles.panel}>
          <div className={styles.panelHead}><div><h2 data-jd-type-exception>Aktivitas terbaru</h2><p data-jd-type-exception>{period.label}</p></div></div>
          {activities.length ? <div className={styles.activityList}>{activities.map(item => (
            <article className={styles.activityRow} key={item.id}>
              <span className={styles.activityIcon}>{item.type === "request" ? <ClipboardList size={16}/> : item.type === "order" ? <Layers3 size={16}/> : <FileCheck2 size={16}/>}</span>
              <div className={styles.activityCopy}><strong>{item.title}</strong><span data-jd-type-exception>{item.detail}</span></div>
              <time className={styles.activityTime} dateTime={item.date}>{activityDate(item.date)}</time>
            </article>
          ))}</div> : <EmptyState icon={Layers3} title="Belum ada aktivitas" message={queryErrors ? "Sebagian data aktivitas mungkin belum tersedia." : "Pembaruan pesanan dan proyek pada periode ini akan muncul di sini."}/>}
        </section>
      </div>
    </div>
  );
}
