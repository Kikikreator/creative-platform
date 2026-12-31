import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, MessageSquareQuote } from "lucide-react";
import { RatingStar, RatingStars, TestimonialList, type PublicTestimonial } from "../testimonial-review";
import { createClient } from "@/lib/supabase/server";
import styles from "./testimonials.module.css";

export const metadata = {
  title: "Testimoni Klien | Kiki Kreator Jasa Desain",
  description: "Pengalaman klien yang telah menyelesaikan proyek bersama Kiki Kreator Jasa Desain.",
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
    <div className={styles.page}>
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
            <span className={styles.ratingIcon}><RatingStar size={24} /></span>
          </div>
          <div className={styles.stars}><RatingStars rating={Number(roundedAverage)} size={18} /></div>
          <p>Berdasarkan {total.toLocaleString("id-ID")} testimoni yang telah dipublikasikan.</p>
          <div className={styles.ratingBars}>
            {distribution.map((item) => (
              <div className={styles.ratingBarRow} key={item.rating}>
                <span>{item.rating} <RatingStar size={11} /></span>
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
            <h2>Ulasan klien</h2>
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
          <TestimonialList items={testimonials} />
        ) : (
          <div className={styles.emptyState}>
            <MessageSquareQuote size={25} />
            <strong>Belum ada testimoni yang dipublikasikan</strong>
            <p>Testimoni klien akan muncul di halaman ini setelah proyek selesai dan ulasan disetujui admin.</p>
          </div>
        )}
      </section>
    </div>
  );
}
