import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, CalendarDays, MessageSquareQuote, Star } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import styles from "./testimonials.module.css";

export const metadata = {
  title: "Testimoni Klien | Kiki Kreator Jasa Desain",
  description: "Pengalaman klien yang telah menyelesaikan proyek bersama Kiki Kreator Jasa Desain.",
};

type PublicTestimonial = {
  id: string;
  customer_name: string;
  customer_city: string | null;
  service_name_snapshot: string;
  rating: number;
  testimonial: string;
  submitted_at: string;
};

export default async function PublicTestimonialsPage() {
  await connection();
  let testimonials: PublicTestimonial[] = [];
  let databaseError = false;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("design_testimonials")
      .select("id,customer_name,customer_city,service_name_snapshot,rating,testimonial,submitted_at")
      .eq("status", "published")
      .order("submitted_at", { ascending: false })
      .limit(1000);
    if (error) databaseError = true;
    else testimonials = (data ?? []) as PublicTestimonial[];
  } catch {
    databaseError = true;
  }

  const total = testimonials.length;
  const average = total
    ? testimonials.reduce((sum, item) => sum + Number(item.rating || 0), 0) / total
    : 0;
  const roundedAverage = average.toFixed(1);
  const distribution = [5, 4, 3, 2, 1].map((rating) => ({
    rating,
    count: testimonials.filter((item) => Number(item.rating) === rating).length,
  }));

  return (
    <main className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <span className={styles.kicker}>PENGALAMAN KLIEN</span>
          <h1>Testimoni klien Kiki Kreator</h1>
          <p>Ulasan dari klien yang telah menyelesaikan proyek desain bersama tim Kiki Kreator.</p>
          <Link href="/jasa-desain/layanan" className={styles.primaryLink}>Lihat layanan <ArrowRight size={15} /></Link>
        </div>
        <div className={styles.ratingCard}>
          <div className={styles.ratingTop}>
            <div>
              <span className={styles.ratingCaption}>RATING KESELURUHAN</span>
              <strong className={styles.ratingValue}>{roundedAverage}</strong>
            </div>
            <span className={styles.ratingIcon}><Star size={24} fill="currentColor" /></span>
          </div>
          <div className={styles.stars} aria-label={`Rata-rata ${roundedAverage} dari 5 bintang`}>
            {Array.from({ length: 5 }, (_, index) => <Star key={index} size={17} fill={index < Math.round(average) ? "currentColor" : "none"} />)}
          </div>
          <p>Berdasarkan {total.toLocaleString("id-ID")} testimoni yang telah dipublikasikan.</p>
          <div className={styles.ratingBars}>
            {distribution.map((item) => (
              <div className={styles.ratingBarRow} key={item.rating}>
                <span>{item.rating} <Star size={10} fill="currentColor" /></span>
                <div><i style={{ width: `${total ? (item.count / total) * 100 : 0}%` }} /></div>
                <small>{item.count}</small>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.listSection}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.kicker}>CERITA MEREKA</span>
            <h2>Pengalaman setelah proyek selesai</h2>
            <p>Setiap ulasan ditampilkan setelah diperiksa oleh admin.</p>
          </div>
          <span className={styles.totalPill}>{total.toLocaleString("id-ID")} ulasan</span>
        </div>

        {databaseError ? (
          <div className={styles.emptyState} role="status">
            <MessageSquareQuote size={25} />
            <strong>Testimoni belum dapat dimuat</strong>
            <p>Data testimoni sedang tidak dapat diakses. Silakan coba kembali nanti.</p>
          </div>
        ) : testimonials.length ? (
          <div className={styles.testimonialGrid}>
            {testimonials.map((item) => (
              <article className={styles.testimonialCard} key={item.id}>
                <div className={styles.cardStars} aria-label={`Rating ${item.rating} dari 5`}>
                  {Array.from({ length: 5 }, (_, index) => <Star key={index} size={15} fill={index < item.rating ? "currentColor" : "none"} />)}
                </div>
                <blockquote>“{item.testimonial}”</blockquote>
                <div className={styles.cardFooter}>
                  <span className={styles.avatar}>{item.customer_name.trim().charAt(0).toUpperCase() || "K"}</span>
                  <span><strong>{item.customer_name}</strong><small>{[item.service_name_snapshot, item.customer_city].filter(Boolean).join(" · ")}</small></span>
                  <time dateTime={item.submitted_at} aria-label={`Tanggal testimoni ${new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(new Date(item.submitted_at))}`}><CalendarDays size={13}/>{new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(item.submitted_at))}</time>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className={styles.emptyState}>
            <MessageSquareQuote size={25} />
            <strong>Belum ada testimoni yang dipublikasikan</strong>
            <p>Testimoni klien akan muncul di halaman ini setelah proyek selesai dan ulasan disetujui admin.</p>
          </div>
        )}
      </section>
    </main>
  );
}
