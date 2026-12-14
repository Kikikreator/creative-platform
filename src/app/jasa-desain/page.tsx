import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  Layers3,
  Palette,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getPublicScheduledProjects } from "@/lib/jasa-desain/public-schedule";
import type { PublicDashboardSummary, PublicDesignActivity } from "./dashboard-data";
import { formatPublicDate } from "./dashboard-data";
import styles from "./dashboard.module.css";

export const metadata = {
  title: "Beranda Jasa Desain | Kiki Kreator",
  description: "Ringkasan layanan, aktivitas desain, dan ketersediaan jadwal Kiki Kreator.",
};

async function getPublicDashboardData() {
  try {
    const supabase = await createClient();
    const [summaryResult, publicProjectsResult, testimonialsResult] = await Promise.all([
      supabase.rpc("get_design_public_summary"),
      getPublicScheduledProjects({ limit: 6 }),
      supabase.from("design_testimonials").select("id,customer_name,customer_city,service_name_snapshot,rating,testimonial,submitted_at").eq("status", "published").order("submitted_at", { ascending: false }).limit(1000),
    ]);

    const baseSummary = !summaryResult.error
      ? ((summaryResult.data?.[0] ?? null) as PublicDashboardSummary | null)
      : null;
    const summary = baseSummary
      ? { ...baseSummary, active_public_project_count: publicProjectsResult.count }
      : null;
    const activity = publicProjectsResult.projects as PublicDesignActivity[];

    return {
      summary,
      activity,
      testimonials: testimonialsResult.data ?? [],
      databaseReady: !summaryResult.error && !publicProjectsResult.error,
    };
  } catch {
    return { summary: null, activity: [], testimonials: [], databaseReady: false };
  }
}

function statusClass(status: string) {
  if (status === "Selesai") return styles.statusDone;
  if (status === "Terjadwal") return styles.statusScheduled;
  if (status === "Revisi" || status === "Menunggu pemeriksaan" || status === "Ditunda") return styles.statusReview;
  return styles.statusProgress;
}

function clientToneClass(name: string) {
  const hash = Array.from(name.toLocaleLowerCase("id-ID")).reduce(
    (total, character) => (total * 31 + character.charCodeAt(0)) >>> 0,
    7,
  );
  const tones = [styles.clientTone0, styles.clientTone1, styles.clientTone2, styles.clientTone3, styles.clientTone4, styles.clientTone5];
  return tones[hash % tones.length];
}

export default async function JasaDesainHomePage() {
  await connection();
  const { summary, activity, testimonials, databaseReady } = await getPublicDashboardData();

  const metrics = [
    {
      label: "Jenis layanan",
      value: summary ? String(summary.active_service_count).padStart(2, "0") : "—",
      note: "Layanan aktif",
      icon: Layers3,
    },
    {
      label: "Desainer tersedia",
      value: summary ? String(summary.available_designer_count).padStart(2, "0") : "—",
      note: "Profil publik dengan kapasitas",
      icon: Palette,
    },
    {
      label: "Proyek berjalan",
      value: summary ? String(summary.active_public_project_count).padStart(2, "0") : "—",
      note: "Proyek yang diizinkan tampil",
      icon: BriefcaseBusiness,
    },
    {
      label: "Slot berikutnya",
      value: summary?.next_available_date ? formatPublicDate(summary.next_available_date) : "—",
      note: "Berdasarkan kapasitas kalender",
      icon: CalendarDays,
    },
  ];

  return (
    <div className={styles.page}>
      <section className={styles.pageHeading}>
        <div>
          <span className={styles.kicker}>KIKI CREATOR · CREATIVE SERVICE</span>
          <h1>Temukan layanan desain untuk idemu</h1>
          <p>Pilih layanan, lihat paket, dan periksa jadwal sebelum mengirim brief desain.</p>
        </div>
        <Link href="/jasa-desain/layanan" className={styles.primaryButton}>
          Jelajahi layanan <ArrowRight size={16} />
        </Link>
      </section>

      <section className={styles.metricGrid} aria-label="Ringkasan layanan">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <article className={styles.metricCard} key={metric.label}>
              <span className={styles.metricIcon}><Icon size={19} strokeWidth={1.9} /></span>
              <span className={styles.metricLabel}>{metric.label}</span>
              <strong className={styles.metricValue}>{metric.value}</strong>
              <span className={styles.metricNote}>{metric.note}</span>
            </article>
          );
        })}
      </section>

      {!databaseReady && (
        <div className={styles.databaseNotice} role="status">
          Data beranda belum dapat dimuat. Periksa koneksi database dan konfigurasi Jasa Desain.
        </div>
      )}

      {activity.length > 0 && <section className={styles.activitySection}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.kicker}>PROYEK DI KALENDER UMUM</span>
            <h2>Aktivitas desain</h2>
          </div>
          <Link href="/jasa-desain/kalender" className={styles.textLink}>
            Lihat kalender <ArrowRight size={15} />
          </Link>
        </div>

        <div className={styles.activityList}>
          {activity.map((item, index) => (
            <article className={styles.activityCard} key={`${item.customer_name}-${item.start_date}-${index}`}>
              <div className={styles.activityMain}>
                <span className={styles.activityIndex}>{String(index + 1).padStart(2, "0")}</span>
                <div className={styles.activityCopy}>
                  <span className={`${styles.activityClient} ${clientToneClass(item.customer_name)}`}>{item.customer_name}</span>
                  <h3>{item.service_name}</h3>
                  <p>Desainer: <strong>{item.designer_name}</strong></p>
                </div>
              </div>
              <div className={styles.activityMeta}>
                <div>
                  <span>Mulai</span>
                  <strong>{formatPublicDate(item.start_date)}</strong>
                </div>
                <div>
                  <span>Target selesai</span>
                  <strong>{formatPublicDate(item.target_completion_date)}</strong>
                </div>
                <span className={`${styles.status} ${statusClass(item.status_label)}`}>{item.status_label}</span>
              </div>
            </article>
          ))}
        </div>
      </section>}

      <section className={styles.bottomLinks} aria-label="Akses cepat">
        <Link href="/jasa-desain/layanan" className={styles.quickLink}>
          <span className={styles.quickIcon}><Layers3 size={18} /></span>
          <span><strong>Semua layanan</strong><small>Temukan jenis desain yang dibutuhkan</small></span>
          <ArrowRight size={16} />
        </Link>
        <Link href="/jasa-desain/kalender" className={styles.quickLink}>
          <span className={styles.quickIcon}><CalendarDays size={18} /></span>
          <span><strong>Kalender umum</strong><small>Periksa kapasitas sebelum memesan</small></span>
          <ArrowRight size={16} />
        </Link>
      </section>

      {testimonials.length > 0 && <section className="mt-12 border-t border-[#E5E7EB] pt-9">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><span className={styles.kicker}>PENGALAMAN KONSUMEN</span><h2 className="mt-1 text-2xl font-bold text-[#17211A]">Apa kata klien kami</h2><p className="mt-1 text-sm text-[#64748B]">Ulasan dari klien yang telah menyetujui hasil preview desain.</p></div><Link href="/jasa-desain/testimoni" className={styles.textLink}>Lihat semua testimoni <ArrowRight size={15}/></Link></div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {testimonials.map((item) => <article key={item.id} className="rounded-xl border border-[#E5E7EB] bg-white p-5">
            <div className="flex items-center gap-1 text-[#B8860B]" aria-label={`Rating ${item.rating} dari 5`}>{Array.from({length:5},(_,i)=><span key={i}>{i < item.rating ? "★" : "☆"}</span>)}</div>
            <p className="mt-3 text-sm leading-6 text-[#334155]">“{item.testimonial}”</p>
            <div className="mt-4 border-t border-[#EEF1EE] pt-3"><strong className="text-xs text-[#17211A]">{item.customer_name}</strong><span className="mt-1 block text-[11px] text-[#64748B]">{[item.service_name_snapshot, item.customer_city].filter(Boolean).join(" · ")}</span></div>
          </article>)}
        </div>
      </section>}

      <footer className={styles.footer}>
        <span>© {new Date().getFullYear()} Kiki Kreator</span>
        <span>Jasa Desain</span>
      </footer>
    </div>
  );
}
