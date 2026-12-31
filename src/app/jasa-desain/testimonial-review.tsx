import { Star } from "lucide-react";
import styles from "./testimonial-review.module.css";

export type PublicTestimonial = {
  id: string;
  customer_name: string;
  customer_city: string | null;
  service_name_snapshot: string;
  rating: number;
  testimonial: string;
  submitted_at: string;
};

export function RatingStar({ filled = true, size = 16 }: { filled?: boolean; size?: number }) {
  return (
    <Star
      size={size}
      strokeWidth={1.6}
      color={filled ? "#FFB800" : "#CAD2CA"}
      fill={filled ? "#FFC107" : "none"}
      className={filled ? styles.filledStar : styles.emptyStar}
      aria-hidden="true"
    />
  );
}

export function RatingStars({ rating, size = 16 }: { rating: number; size?: number }) {
  const value = Math.min(5, Math.max(0, Number(rating) || 0));
  return (
    <div className={styles.stars} role="img" aria-label={`Rating ${value} dari 5 bintang`}>
      {Array.from({ length: 5 }, (_, index) => <RatingStar key={index} filled={index < Math.round(value)} size={size} />)}
    </div>
  );
}

function Review({ item }: { item: PublicTestimonial }) {
  const date = new Date(item.submitted_at);
  const dateLabel = Number.isNaN(date.getTime()) ? null : new Intl.DateTimeFormat("id-ID", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta",
  }).format(date);
  return (
    <article className={styles.review}>
      <span className={styles.avatar} aria-hidden="true">{item.customer_name.trim().charAt(0).toUpperCase() || "K"}</span>
      <div className={styles.body}>
        <header className={styles.meta}>
          <strong>{item.customer_name}</strong>
          {dateLabel && <time dateTime={item.submitted_at}>{dateLabel}</time>}
        </header>
        <RatingStars rating={item.rating} size={15} />
        <p className={styles.comment}>{item.testimonial}</p>
        <p className={styles.service} data-jd-type-exception>{item.service_name_snapshot}</p>
      </div>
    </article>
  );
}

export function TestimonialList({ items }: { items: PublicTestimonial[] }) {
  return (
    <div className={styles.list}>
      {items.map((item) => <Review item={item} key={item.id} />)}
    </div>
  );
}
