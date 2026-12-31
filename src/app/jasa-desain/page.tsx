import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  ArrowUpRight,
  BookImage,
  CalendarDays,
  ClipboardList,
  Image as ImageIcon,
  Mail,
  Megaphone,
  Package,
  Palette,
  PanelsTopLeft,
  SearchCheck,
  Shapes,
  Sparkles,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatIDR, type DesignPackage, type DesignService } from "./catalog-data";
import { formatPublicDate, type PublicDashboardSummary } from "./dashboard-data";
import { RatingStars, TestimonialList, type PublicTestimonial } from "./testimonial-review";
import styles from "./public-home.module.css";

export const metadata = {
  title: "Beranda Jasa Desain | Kiki Kreator",
  description: "Pilih layanan desain, bandingkan harga paket, dan cek jadwal pemesanan Kiki Kreator.",
};

const iconMap = {
  panels: PanelsTopLeft,
  image: ImageIcon,
  megaphone: Megaphone,
  palette: Palette,
  book: BookImage,
  package: Package,
  mail: Mail,
  boxes: Shapes,
} as const;

type HomePackage = Pick<DesignPackage, "service_id" | "price">;

async function getHomeData() {
  try {
    const supabase = await createClient();
    const [summaryResult, servicesResult, packagesResult, testimonialsResult] = await Promise.all([
      supabase.rpc("get_design_public_summary"),
      supabase.from("design_services")
        .select("id, name, slug, short_description, description, icon_key, sort_order, is_active")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase.from("design_packages")
        .select("service_id, price")
        .eq("is_active", true),
      supabase.from("design_testimonials")
        .select("id,customer_name,customer_city,service_name_snapshot,rating,testimonial,submitted_at")
        .eq("status", "published")
        .order("submitted_at", { ascending: false })
        .limit(1000),
    ]);

    return {
      summary: summaryResult.error ? null : ((summaryResult.data?.[0] ?? null) as PublicDashboardSummary | null),
      services: servicesResult.error ? [] : (servicesResult.data ?? []) as DesignService[],
      packages: packagesResult.error ? [] : (packagesResult.data ?? []) as HomePackage[],
      testimonials: testimonialsResult.error ? [] : (testimonialsResult.data ?? []) as PublicTestimonial[],
      catalogError: Boolean(servicesResult.error),
      pricesReady: !packagesResult.error,
    };
  } catch {
    return { summary: null, services: [], packages: [], testimonials: [], catalogError: true, pricesReady: false };
  }
}

const steps = [
  { icon: Palette, title: "Pilih layanan & paket", description: "Bandingkan harga, hasil desain, dan estimasi pengerjaan." },
  { icon: ClipboardList, title: "Kirim brief desain", description: "Periksa jadwal, isi kebutuhan desain, lalu tunggu konfirmasi pesanan." },
  { icon: SearchCheck, title: "Pantau pesanan", description: "Ikuti pembayaran, progres, revisi, dan pengiriman desain melalui portal." },
];

export default async function JasaDesainHomePage() {
  await connection();
  const { summary, services, packages, testimonials, catalogError, pricesReady } = await getHomeData();
  const nextDate = summary?.next_available_date;
  const priceByService = new Map<string, number>();
  for (const item of packages) {
    if (item.price === null || item.price === undefined || String(item.price).trim() === "") continue;
    const price = Number(item.price);
    if (!Number.isFinite(price) || price < 0) continue;
    priceByService.set(item.service_id, Math.min(priceByService.get(item.service_id) ?? Infinity, price));
  }
  const averageRating = testimonials.length
    ? (testimonials.reduce((sum, item) => sum + Number(item.rating || 0), 0) / testimonials.length).toFixed(1)
    : null;

  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <span className={styles.brand}>KIKI KREATOR · JASA DESAIN</span>
          <h1 data-jd-type-exception>Desain yang tepat untuk kebutuhanmu.</h1>
          <p>Mulai dari konten media sosial hingga identitas brand. Temukan paket desain yang sesuai dengan ide dan kebutuhanmu.</p>
          <div className={styles.heroActions}>
            <Link href="#layanan" className={styles.primaryButton}>Pilih layanan desain <ArrowRight size={17} /></Link>
            <Link href="/jasa-desain/desain-custom" className={styles.customButton}>Desain custom <ArrowUpRight size={15} /></Link>
          </div>
        </div>

        <div className={styles.schedule}>
          <div className={styles.scheduleHeader}>
            <span className={styles.scheduleIcon}><CalendarDays size={22} strokeWidth={1.8} /></span>
            <div><strong>Jadwal pemesanan</strong><small>Ketersediaan pengerjaan</small></div>
          </div>
          <div className={styles.scheduleDate}>
            <span>{nextDate ? "Slot berikutnya" : "Ketersediaan saat ini"}</span>
            <strong>{nextDate ? formatPublicDate(nextDate) : summary ? "Belum ada slot" : "Jadwal belum termuat"}</strong>
            <p>{nextDate ? "Periksa slot sesuai tanggal yang kamu inginkan." : "Periksa tanggal dan kapasitas sebelum memesan."}</p>
          </div>
          <Link href="/jasa-desain/kalender" className={styles.scheduleLink}>Lihat kalender <ArrowRight size={16} /></Link>
        </div>
      </section>

      <section className={styles.servicesSection} id="layanan">
        <div className={styles.sectionHeading}>
          <div>
            <h2>Layanan desain</h2>
            <p>Pilih kategori untuk melihat detail paket, harga, dan waktu pengerjaan.</p>
          </div>
          <Link href="/jasa-desain/layanan" className={styles.textLink}>Semua layanan <ArrowRight size={16} /></Link>
        </div>
        {services.length > 0 ? (
          <div className={styles.serviceGrid}>
            {services.slice(0, 6).map((service) => {
              const Icon = iconMap[service.icon_key as keyof typeof iconMap] ?? Sparkles;
              const price = priceByService.get(service.id);
              return (
                <Link href={`/jasa-desain/layanan/${service.slug}`} className={styles.serviceCard} key={service.id}>
                  <div className={styles.serviceTop}>
                    <span className={styles.serviceIcon}><Icon size={22} strokeWidth={1.8} /></span>
                    <ArrowUpRight size={18} className={styles.serviceArrow} />
                  </div>
                  <h3>{service.name}</h3>
                  <p>{service.short_description}</p>
                  <div className={styles.serviceBottom}>
                    {price !== undefined ? (
                      <><small>Mulai dari</small><strong>{formatIDR(price)}</strong></>
                    ) : (
                      <strong>{pricesReady ? "Penawaran khusus" : "Lihat paket & harga"}</strong>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className={styles.empty} role="status">
            <p>{catalogError ? "Layanan belum dapat dimuat. Silakan coba kembali nanti." : "Belum ada layanan yang tersedia saat ini."}</p>
            <Link href="/jasa-desain/layanan" className={styles.textLink}>Lihat katalog <ArrowRight size={15} /></Link>
          </div>
        )}
      </section>

      <section className={styles.orderSection}>
        <div className={styles.sectionHeading}><h2>Cara memesan</h2></div>
        <div className={styles.steps}>
          {steps.map(({ icon: Icon, title, description }, index) => (
            <article className={styles.step} key={title}>
              <div className={styles.stepMark}><Icon size={20} strokeWidth={1.8} /><span aria-label={`Langkah ${index + 1}`}>{index + 1}</span></div>
              <div><h3>{title}</h3><p>{description}</p></div>
            </article>
          ))}
        </div>
        <div className={styles.track}>
          <div><strong>Sudah punya pesanan?</strong><p>Gunakan kode proyek untuk melihat perkembangan desainmu.</p></div>
          <Link href="/jasa-desain/lacak" className={styles.textLink}>Lacak pesanan <ArrowRight size={16} /></Link>
        </div>
      </section>

      {testimonials.length > 0 && (
        <section className={styles.reviewsSection}>
          <div className={styles.sectionHeading}>
            <div>
              <h2>Apa kata klien kami</h2>
              {averageRating && <div className={styles.reviewSummary}><RatingStars rating={Number(averageRating)} size={16} /><strong>{averageRating}/5</strong><span>· {testimonials.length.toLocaleString("id-ID")} ulasan</span></div>}
            </div>
            <Link href="/jasa-desain/testimoni" className={styles.textLink}>Semua testimoni <ArrowRight size={16} /></Link>
          </div>
          <TestimonialList items={testimonials.slice(0, 3)} />
        </section>
      )}

      <footer className={styles.footer}>
        <span>© {new Date().getFullYear()} Kiki Kreator</span>
        <span>Jasa Desain</span>
      </footer>
    </div>
  );
}
