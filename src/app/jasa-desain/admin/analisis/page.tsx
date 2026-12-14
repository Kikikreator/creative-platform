import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ChartNoAxesCombined } from "lucide-react";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { getDesignPeriod, periodDateKey, sumMoney } from "@/lib/jasa-desain/admin-period";
import { formatIDR } from "../../catalog-data";
import { BarChart } from "../visuals";
import styles from "../analytics.module.css";

export const metadata = { title: "Analisis Jasa Desain | Admin Kiki Kreator" };
type Props = { searchParams: Promise<{ bulan?: string }> };

function groupCount<T>(rows: T[], key: (row: T) => string | null | undefined) {
  const map = new Map<string, number>();
  rows.forEach((row) => {
    const value = key(row) || "Tidak diketahui";
    map.set(value, (map.get(value) ?? 0) + 1);
  });
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    waiting_dp_payment: "Menunggu pembayaran awal", scheduled: "Terjadwal", in_progress: "Dalam pengerjaan",
    waiting_customer_review: "Menunggu pemeriksaan", revision: "Revisi", waiting_final_payment: "Menunggu pelunasan",
    waiting_final_delivery: "Menunggu konfirmasi admin", completed: "Selesai", cancelled: "Dibatalkan", on_hold: "Ditunda",
  };
  return labels[status] ?? status.replaceAll("_", " ");
}

export default async function DesignAnalyticsPage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const period = getDesignPeriod(params.bulan);
  const context = await getDesignAdminContext();
  if (!context) redirect("/jasa-desain/login?next=%2Fjasa-desain%2Fadmin%2Fanalisis");
  const supabase = context.supabase;

  let requestQuery = supabase.from("design_order_requests").select("id,status,service_name_snapshot,created_at").order("created_at", { ascending: true }).limit(3000);
  let orderQuery = supabase.from("design_orders").select("id,status,total_amount,created_at").order("created_at", { ascending: true }).limit(3000);
  let completedQuery = supabase.from("design_orders").select("id,completed_at").eq("status", "completed").order("completed_at", { ascending: true }).limit(3000);
  let invoiceQuery = supabase.from("design_invoices").select("id,amount,verified_at").eq("status", "paid").order("verified_at", { ascending: true }).limit(3000);
  if (period.from && period.to) {
    requestQuery = requestQuery.gte("created_at", period.from).lt("created_at", period.to);
    orderQuery = orderQuery.gte("created_at", period.from).lt("created_at", period.to);
    completedQuery = completedQuery.gte("completed_at", period.from).lt("completed_at", period.to);
    invoiceQuery = invoiceQuery.gte("verified_at", period.from).lt("verified_at", period.to);
  }

  const [requestsResult, ordersResult, completedResult, invoicesResult] = await Promise.all([requestQuery, orderQuery, completedQuery, invoiceQuery]);
  const requests = requestsResult.data ?? [];
  const orders = ordersResult.data ?? [];
  const completedProjects = completedResult.data ?? [];
  const invoices = invoicesResult.data ?? [];

  const converted = requests.filter((item) => item.status === "converted").length;
  const conversionRate = requests.length ? converted / requests.length * 100 : 0;
  const validProjects = orders.filter((item) => item.status !== "cancelled");
  const averageProjectValue = validProjects.length ? sumMoney(validProjects, (item) => item.total_amount) / validProjects.length : 0;
  const received = sumMoney(invoices, (item) => item.amount);
  const serviceGroups = groupCount(requests, (item) => item.service_name_snapshot);
  const statusGroups = groupCount(orders, (item) => statusLabel(item.status));

  const trendMap = new Map<string, number>();
  requests.forEach((item) => {
    const dateKey = periodDateKey(item.created_at);
    const key = period.key === "all" ? dateKey.slice(0, 7) : dateKey.slice(8, 10);
    trendMap.set(key, (trendMap.get(key) ?? 0) + 1);
  });
  let trend = [...trendMap.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  if (period.key === "all") trend = trend.slice(-12);
  else {
    const [year, month] = period.key.split("-").map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    trend = Array.from({ length: Math.ceil(daysInMonth / 5) }, (_, index) => {
      const start = index * 5 + 1;
      const end = Math.min(start + 4, daysInMonth);
      const value = requests.filter((item) => {
        const day = Number(periodDateKey(item.created_at).slice(8, 10));
        return day >= start && day <= end;
      }).length;
      return [`${String(start).padStart(2, "0")}–${String(end).padStart(2, "0")}`, value] as [string, number];
    });
  }
  const chartData = trend.map(([key, value]) => ({
    label: period.key === "all"
      ? new Intl.DateTimeFormat("id-ID", { month: "short", timeZone: "Asia/Jakarta" }).format(new Date(`${key}-15T12:00:00+07:00`))
      : key,
    value,
  }));
  const maxService = Math.max(1, ...serviceGroups.map(([, count]) => count));
  const maxStatus = Math.max(1, ...statusGroups.map(([, count]) => count));
  const errorMessage = [requestsResult.error?.message, ordersResult.error?.message, completedResult.error?.message, invoicesResult.error?.message].filter(Boolean).join(" · ");

  return (
    <div className={styles.page}>
      <header className={styles.heading}><div><h1>Analisis</h1><p>Gambaran singkat performa pesanan, konversi, dan penerimaan untuk {period.label}.</p></div><span className={styles.period}><ChartNoAxesCombined size={14}/> {period.label}</span></header>
      {errorMessage && <p className={styles.error}>Data analisis belum lengkap: {errorMessage}</p>}

      <section className={styles.statGrid}>
        <article className={styles.stat}><span>Total permintaan</span><strong>{requests.length}</strong><small>Brief yang masuk pada periode ini</small></article>
        <article className={styles.stat}><span>Menjadi proyek</span><strong>{converted}</strong><small>Permintaan yang dikonfirmasi</small></article>
        <article className={styles.stat}><span>Rasio konversi</span><strong>{conversionRate.toFixed(1)}%</strong><small>Dari permintaan menjadi proyek</small></article>
        <article className={styles.stat}><span>Penerimaan</span><strong>{formatIDR(received)}</strong><small>Pembayaran yang sudah diverifikasi</small></article>
      </section>

      <section className={styles.mainGrid}>
        <article className={styles.panel}>
          <h2>Tren permintaan</h2><p className={styles.panelSub}>Pergerakan jumlah brief masuk {period.key === "all" ? "per bulan" : "per lima hari"}.</p>
          {requests.length ? <div className={styles.chart}><BarChart data={chartData} valueLabel="Tren permintaan jasa desain"/></div> : <div className={styles.empty}>Belum ada permintaan pada periode ini.</div>}
        </article>
        <article className={styles.panel}>
          <h2>Alur konversi</h2><p className={styles.panelSub}>Perbandingan permintaan yang masuk hingga menjadi proyek.</p>
          <div className={styles.funnel}>
            {[{ label: "Permintaan masuk", value: requests.length }, { label: "Proyek dikonfirmasi", value: converted }, { label: "Proyek berjalan / selesai", value: validProjects.length }, { label: "Proyek selesai", value: completedProjects.length }].map((item) => <div className={styles.funnelItem} key={item.label}><div className={styles.funnelTop}><span>{item.label}</span><strong>{item.value}</strong></div><div className={styles.bar}><span style={{ width: `${item.value ? Math.max(4, item.value / Math.max(1, requests.length) * 100) : 0}%` }}/></div></div>)}
          </div>
          <p className={styles.panelSub} style={{ marginTop: 18 }}>Rata-rata nilai proyek: <strong style={{ color: "#26372a" }}>{formatIDR(averageProjectValue)}</strong></p>
        </article>
      </section>

      <section className={styles.serviceGrid}>
        <article className={styles.panel}>
          <h2>Permintaan berdasarkan layanan</h2><p className={styles.panelSub}>Layanan yang paling banyak dipilih konsumen.</p>
          {serviceGroups.length ? <div className={styles.serviceList}>{serviceGroups.slice(0, 6).map(([name, count]) => <div className={styles.serviceItem} key={name}><div className={styles.serviceTop}><span>{name}</span><strong>{count}</strong></div><div className={styles.bar}><span style={{ width: `${count / maxService * 100}%` }}/></div></div>)}</div> : <div className={styles.empty}>Belum ada data layanan.</div>}
        </article>
        <article className={styles.panel}>
          <h2>Status proyek</h2><p className={styles.panelSub}>Komposisi proyek yang tercatat pada periode ini.</p>
          {statusGroups.length ? <div className={styles.statusList}>{statusGroups.slice(0, 6).map(([status, count]) => <div className={styles.statusItem} key={status}><span>{status}</span><strong>{count}</strong></div>)}</div> : <div className={styles.empty}>Belum ada proyek pada periode ini.</div>}
        </article>
      </section>
    </div>
  );
}
