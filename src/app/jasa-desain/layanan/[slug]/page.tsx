import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { Metadata } from "next";
import {
  ArrowLeft,
  ArrowUpRight,
  BookImage,
  Clock3,
  CheckCircle2,
  Image as ImageIcon,
  Mail,
  Megaphone,
  Package,
  Palette,
  PanelsTopLeft,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_DESIGN_SERVICES,
  formatIDR,
  type DesignPackage,
  type DesignService,
} from "../../catalog-data";
import styles from "./page.module.css";

const iconMap = {
  panels: PanelsTopLeft,
  image: ImageIcon,
  megaphone: Megaphone,
  palette: Palette,
  book: BookImage,
  package: Package,
  mail: Mail,
  boxes: Package,
} as const;

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const service = DEFAULT_DESIGN_SERVICES.find((item) => item.slug === slug);
  return {
    title: `${service?.name ?? "Layanan Desain"} | Kiki Kreator`,
    description: service?.short_description ?? "Detail layanan desain Kiki Kreator.",
  };
}

export default async function DesignServiceDetailPage({ params }: Props) {
  const { slug } = await params;
  await connection();

  let service: DesignService | null =
    DEFAULT_DESIGN_SERVICES.find((item) => item.slug === slug) ?? null;
  let packages: DesignPackage[] = [];

  try {
    const supabase = await createClient();
    const { data: serviceRow, error: serviceError } = await supabase
      .from("design_services")
      .select("id, name, slug, short_description, description, icon_key, sort_order, is_active")
      .eq("slug", slug)
      .eq("is_active", true)
      .maybeSingle();

    if (!serviceError) {
      service = serviceRow ? (serviceRow as DesignService) : null;
    }

    if (!serviceError && serviceRow) {
      const { data: packageRows, error: packageError } = await supabase
        .from("design_packages")
        .select("id, service_id, name, slug, description, price, output_summary, estimated_days, free_revision_count, additional_revision_fee, deliverable_formats, features, is_featured, sort_order, is_active")
        .eq("service_id", serviceRow.id)
        .eq("is_active", true)
        .order("sort_order", { ascending: true });

      if (!packageError) packages = (packageRows ?? []) as DesignPackage[];
    }
  } catch {
    // Kategori dasar tetap dapat dibaca sebelum database dikonfigurasi.
  }

  if (!service) notFound();

  const Icon = iconMap[service.icon_key as keyof typeof iconMap] ?? Sparkles;

  return (
    <div className={styles.page}>
      <Link href="/jasa-desain/layanan" className={styles.backLink}>
        <ArrowLeft size={15} /> Semua layanan
      </Link>

      <section className={styles.serviceHeader}>
        <div className={styles.serviceIcon}><Icon size={27} strokeWidth={1.8} /></div>
        <div className={styles.serviceCopy}>
          <h1>{service.name}</h1>
          <p>{service.description || service.short_description}</p>
        </div>
      </section>

      <section className={styles.packages}>
        <div className={styles.sectionHead}>
          <h2>Paket tersedia</h2>
        </div>

        {packages.length ? (
          <div className={styles.grid}>
            {packages.map((item) => (
              <article className={`${styles.card} ${item.is_featured ? styles.featured : ""}`} key={item.id}>
                <div className={styles.packageTitleRow}>
                  <h3>{item.name}</h3>
                  {item.is_featured && <span data-jd-type-exception className={styles.recommended}>Rekomendasi</span>}
                </div>
                {item.description && <p className={styles.description}>{item.description}</p>}
                <div className={styles.price}>{formatIDR(item.price)}</div>
                <div className={styles.facts}>
                  <span><ImageIcon size={15} /> {item.output_summary}</span>
                  <span><Clock3 size={15} /> Estimasi {item.estimated_days} hari kerja</span>
                  <span><RefreshCw size={15} /> {item.free_revision_count} kali revisi gratis</span>
                  {item.additional_revision_fee > 0 && <span><RefreshCw size={15} /> Revisi tambahan {formatIDR(item.additional_revision_fee)} / kali</span>}
                </div>
                {item.features.length > 0 && (
                  <ul className={styles.features}>
                    {item.features.map((feature, index) => (
                      <li key={`${item.id}-feature-${index}`}>
                        <CheckCircle2 className={styles.featureCheck} size={16} strokeWidth={2} aria-hidden="true" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {item.deliverable_formats.length > 0 && (
                  <div className={styles.formats}>
                    {item.deliverable_formats.map((format) => <span key={format}>{format}</span>)}
                  </div>
                )}
                <div className={styles.packageFoot}>
                  <Link href={`/jasa-desain/pesan?service=${service.slug}&package=${item.id}`} className={styles.choosePackage}>
                    Pilih paket <ArrowUpRight size={15} />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className={styles.empty}>
            <span><Package size={24} /></span>
            <div>
              <h3>Belum ada paket tersedia</h3>
              <p>Layanan ini tersedia melalui penawaran khusus.</p>
            </div>
          </div>
        )}
        {packages.length === 0 && <div className={styles.customQuote}>
          <strong>Ajukan kebutuhan desainmu</strong>
          <Link href={`/jasa-desain/desain-custom?service=${encodeURIComponent(service.slug)}`}>
            Minta penawaran <ArrowUpRight size={15} />
          </Link>
        </div>}
      </section>

    </div>
  );
}
