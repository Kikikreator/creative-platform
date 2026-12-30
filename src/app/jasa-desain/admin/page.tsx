import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ArrowUpRight, ClipboardList, Clock3, Layers3, CheckCircle2, CreditCard, Sparkles, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { getDesignPeriod, periodDateKey, sumMoney } from "@/lib/jasa-desain/admin-period";
import { formatIDR } from "../catalog-data";
import { BarChart } from "./visuals";
import styles from "./dashboard.module.css";

export const metadata = { title: "Dashboard Jasa Desain | Admin Kiki Kreator" };
type Props = { searchParams: Promise<{ bulan?: string }> };

function Stat({ label, value, note, icon: Icon }: { label: string; value: string | number; note: string; icon: LucideIcon }) {
  return <article className={styles.statCard}>
    <div className={styles.statTop}><span className={styles.statLabel}>{label}</span><span className={styles.statIcon}><Icon size={17}/></span></div>
    <div><strong className={styles.statValue}>{value}</strong><span className={styles.statNote}>{note}</span></div>
  </article>;
}

function trendLabel(key: string, all: boolean) {
  if (all) {
    const date = new Date(`${key}-15T12:00:00+07:00`);
    return new Intl.DateTimeFormat("id-ID", { month: "short", year: "2-digit", timeZone: "Asia/Jakarta" }).format(date);
  }
  return key;
}

export default async function DesignAdminHomePage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const period = getDesignPeriod(params.bulan);
  const context = await getDesignAdminContext();
  if (!context) redirect("/jasa-desain/login?next=%2Fjasa-desain%2Fadmin");
  const supabase = context.supabase;
  const db = createServiceRoleClient();
  const workQueue = await Promise.all([
    db.from("design_order_requests").select("id", {count:"exact",head:true}).in("status",["submitted","reviewed","accepted"]),
    db.from("design_invoices").select("id", {count:"exact",head:true}).eq("status","proof_submitted"),
    db.from("design_invoices").select("id", {count:"exact",head:true}).eq("invoice_type","revision").in("status",["unpaid","rejected"]),
    db.from("design_orders").select("id", {count:"exact",head:true}).lt("target_completion_date",new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())).in("status",["scheduled","in_progress","revision","waiting_customer_review","on_hold"]),
    db.from("design_orders").select("id", {count:"exact",head:true}).eq("status","waiting_final_delivery"),
  ]);
  const tasks = [
    {label:"Pesanan menunggu konfirmasi",href:"/jasa-desain/admin/pesanan?bulan=all"},
    {label:"Bukti pembayaran menunggu verifikasi",href:"/jasa-desain/admin/invoice"},
    {label:"Revisi berbayar menunggu pembayaran",href:"/jasa-desain/admin/invoice"},
    {label:"Proyek melewati target",href:"/jasa-desain/admin/proyek?bulan=all"},
    {label:"Proyek siap pengiriman final",href:"/jasa-desain/admin/proyek?bulan=all"},
  ];


  let requestQuery = supabase.from("design_order_requests").select("id,status,customer_name,service_name_snapshot,created_at").order("created_at", { ascending: false }).limit(2000);
  let orderQuery = supabase.from("design_orders").select("id,project_code,customer_name,service_name_snapshot,status,created_at,updated_at").order("updated_at", { ascending: false }).limit(2000);
  let completedQuery = supabase.from("design_orders").select("id,status,completed_at").eq("status", "completed").order("completed_at", { ascending: false }).limit(2000);
  let invoiceQuery = supabase.from("design_invoices").select("id,amount,invoice_type,verified_at,project_id").eq("status", "paid").order("verified_at", { ascending: false }).limit(3000);
  let earningQuery = supabase.from("design_designer_earnings").select("platform_amount,designer_amount,status,created_at").order("created_at", { ascending: false }).limit(3000);
  let eventQuery = supabase.from("design_project_events").select("id,project_id,event_type,title,description,event_date").order("event_date", { ascending: false }).limit(80);

  if (period.from && period.to) {
    requestQuery = requestQuery.gte("created_at", period.from).lt("created_at", period.to);
    orderQuery = orderQuery.gte("created_at", period.from).lt("created_at", period.to);
    completedQuery = completedQuery.gte("completed_at", period.from).lt("completed_at", period.to);
    invoiceQuery = invoiceQuery.gte("verified_at", period.from).lt("verified_at", period.to);
    earningQuery = earningQuery.gte("created_at", period.from).lt("created_at", period.to);
    eventQuery = eventQuery.gte("event_date", period.from).lt("event_date", period.to);
  }

  const [requestsResult, ordersResult, completedResult, invoicesResult, earningsResult, eventsResult] = await Promise.all([
    requestQuery, orderQuery, completedQuery, invoiceQuery, earningQuery, eventQuery,
  ]);

  const requests = requestsResult.data ?? [];
  const orders = ordersResult.data ?? [];
  const completedProjects = completedResult.data ?? [];
  const invoices = invoicesResult.data ?? [];
  const earnings = earningsResult.data ?? [];
  const events = eventsResult.data ?? [];

  const pendingRequests = requests.filter((item) => ["submitted", "reviewed", "accepted"].includes(item.status)).length;
  const waitingDp = orders.filter((item) => item.status === "waiting_dp_payment").length;
  const inProgress = orders.filter((item) => ["scheduled", "in_progress", "waiting_customer_review", "revision", "waiting_final_payment", "waiting_final_delivery", "on_hold"].includes(item.status)).length;
  const completed = completedProjects.length;
  const received = sumMoney(invoices, (item) => item.amount);
  const platformShare = sumMoney(earnings, (item) => item.platform_amount);
  const designerShare = sumMoney(earnings, (item) => item.designer_amount);

  const buckets = new Map<string, number>();
  const allPeriod = period.key === "all";
  const getBucket = (value: string) => {
    const dateKey = periodDateKey(value);
    if (allPeriod) return dateKey.slice(0, 7);
    const day = Number(dateKey.slice(8, 10));
    const start = Math.floor((day - 1) / 7) * 7 + 1;
    return `${String(start).padStart(2, "0")}–${String(Math.min(start + 6, 31)).padStart(2, "0")}`;
  };
  requests.forEach((item) => buckets.set(getBucket(item.created_at), (buckets.get(getBucket(item.created_at)) ?? 0) + 1));
  const trend = [...buckets.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(allPeriod ? -8 : 0).map(([key, value]) => ({ label: trendLabel(key, allPeriod), value }));
  if (!trend.length && !allPeriod) {
    const [year, month] = period.key.split("-").map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    for (let start = 1; start <= daysInMonth; start += 7) {
      trend.push({ label: `${String(start).padStart(2, "0")}–${String(Math.min(start + 6, daysInMonth)).padStart(2, "0")}`, value: 0 });
    }
  }

  const paymentPlanNoise = /memilih pembayaran|tagihan awal diperbarui|payment.?plan/i;
  const meaningfulEvents = events.filter((event) =>
    !paymentPlanNoise.test(`${event.title} ${event.description} ${event.event_type}`),
  );
  const latestEventByProject = new Map<string, (typeof meaningfulEvents)[number]>();
  meaningfulEvents.forEach((event) => {
    if (!latestEventByProject.has(event.project_id)) latestEventByProject.set(event.project_id, event);
  });

  const orderStatusLabel: Record<string, string> = {
    waiting_dp_payment: "Menunggu pembayaran awal",
    scheduled: "Terjadwal",
    in_progress: "Sedang dikerjakan tim desain",
    waiting_customer_review: "Menunggu pemeriksaan klien",
    revision: "Dalam revisi",
    waiting_final_payment: "Menunggu pelunasan",
    waiting_final_delivery: "Menunggu konfirmasi admin",
    completed: "Proyek selesai",
    cancelled: "Proyek dibatalkan",
    on_hold: "Proyek ditunda",
  };

  const projectActivities = orders.map((order) => {
    const event = latestEventByProject.get(order.id);
    const useEvent = event && new Date(event.event_date).getTime() >= new Date(order.updated_at).getTime();
    if (useEvent && event) {
      return {
        id: `event-${event.id}`,
        title: event.title,
        detail: `${order.project_code} · ${order.customer_name}`,
        date: event.event_date,
        type: "event" as const,
      };
    }
    return {
      id: `order-${order.id}`,
      title: `${order.project_code} · ${order.service_name_snapshot}`,
      detail: `${order.customer_name} · ${orderStatusLabel[order.status] ?? order.status.replaceAll("_", " ")}`,
      date: order.updated_at,
      type: "order" as const,
    };
  });

  const activities = [
    ...projectActivities,
    ...requests.filter((request) => request.status !== "converted").map((request) => ({
      id: `request-${request.id}`,
      title: `Permintaan baru · ${request.service_name_snapshot}`,
      detail: `${request.customer_name} · ${request.status === "submitted" ? "Menunggu ditinjau" : request.status === "reviewed" ? "Sudah ditinjau" : request.status}`,
      date: request.created_at,
      type: "request" as const,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);

  const maxStatus = Math.max(1, pendingRequests, waitingDp, inProgress, completed);
  const errorMessage = [requestsResult.error?.message, ordersResult.error?.message, completedResult.error?.message, invoicesResult.error?.message, earningsResult.error?.message].filter(Boolean).join(" · ");

  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <div><span className={styles.eyebrow}>KIKI CREATOR · JASA DESAIN</span><h1>Dashboard</h1><p>Pantau operasional dan performa layanan untuk {period.label}.</p></div>
        <div className={styles.headingActions}><Link href={`/jasa-desain/admin/pesanan?bulan=${period.key}`} className={styles.primaryLink}>Lihat permintaan <ArrowUpRight size={15}/></Link></div>
      </header>

      {errorMessage && <p className={styles.error}>Sebagian data belum dapat dimuat: {errorMessage}</p>}

      <section className={styles.statGrid} aria-label="Status operasional">
        <Stat label="Antrian pesanan" value={pendingRequests} note={`${requests.length} permintaan pada periode ini`} icon={ClipboardList}/>
        <Stat label="Menunggu pembayaran awal" value={waitingDp} note="Invoice awal belum lunas" icon={Clock3}/>
        <Stat label="Sedang diproses" value={inProgress} note="Proyek aktif dalam pengerjaan" icon={Layers3}/>
        <Stat label="Proyek selesai" value={completed} note="Proyek yang diselesaikan" icon={CheckCircle2}/>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHead}><div><h2>Perlu tindak lanjut</h2><p>Semua proyek aktif, di luar filter periode laporan.</p></div><Clock3 size={18} color="#087D17"/></div>
        <div className={styles.statusList}>{tasks.map((task, index) => <Link className={styles.statusItem} key={task.label} href={task.href}><div className={styles.statusTop}><span>{task.label}</span><strong>{workQueue[index].error ? "—" : workQueue[index].count ?? 0}</strong></div></Link>)}</div>
      </section>

      <section className={styles.revenuePanel}>
        <div><small>PEMBAYARAN TERVERIFIKASI</small><strong className={styles.revenueValue}>{formatIDR(received)}</strong><p>{invoices.length} transaksi pembayaran tercatat pada periode {period.label}.</p></div>
        <div className={styles.revenueBreakdown}>
          <div><span>Bagian pengelola</span><strong>{formatIDR(platformShare)}</strong></div>
          <div><span>Fee desainer</span><strong>{formatIDR(designerShare)}</strong></div>
        </div>
      </section>

      <section className={styles.heroGrid}>
        <article className={styles.panel}>
          <div className={styles.panelHead}><div><h2>Permintaan masuk</h2><p>Jumlah permintaan yang diterima berdasarkan periode.</p></div><span className={styles.chartLegend}>Permintaan</span></div>
          <div className={styles.chartWrap}><BarChart data={trend} valueLabel="Jumlah permintaan desain"/></div>
        </article>
        <article className={styles.panel}>
          <div className={styles.panelHead}><div><h2>Alur pesanan</h2><p>Posisi pesanan saat ini pada periode terpilih.</p></div><Sparkles size={18} color="#087D17"/></div>
          <div className={styles.statusList}>
            {[{ label: "Antrian", value: pendingRequests }, { label: "Menunggu pembayaran awal", value: waitingDp }, { label: "Dalam proses", value: inProgress }, { label: "Selesai", value: completed }].map((item) => <div className={styles.statusItem} key={item.label}><div className={styles.statusTop}><span>{item.label}</span><strong>{item.value}</strong></div><div className={styles.track}><span style={{ width: `${item.value ? Math.max(5, item.value / maxStatus * 100) : 0}%` }}/></div></div>)}
          </div>
        </article>
      </section>

      <section className={styles.activityPanel}>
        <div className={styles.activityHeader}><h2>Aktivitas terbaru</h2><Link href={`/jasa-desain/admin/analisis?bulan=${period.key}`}>Lihat analisis <ArrowUpRight size={13}/></Link></div>
        {activities.length ? <div className={styles.activityList}>{activities.map((item) => <article className={styles.activityRow} key={item.id}><span className={styles.activityIcon}>{item.type === "request" ? <ClipboardList size={16}/> : item.type === "order" ? <Layers3 size={16}/> : <CreditCard size={16}/>}</span><div className={styles.activityCopy}><strong>{item.title}</strong><span>{item.detail}</span></div><time className={styles.activityTime}>{new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(item.date))}</time></article>)}</div> : <p className={styles.empty}>Belum ada aktivitas pada periode ini.</p>}
      </section>
    </div>
  );
}
