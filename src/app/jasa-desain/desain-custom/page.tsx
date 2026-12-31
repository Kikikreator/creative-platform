import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, ClipboardList, FileText, MessageSquare, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { DesignService } from "../catalog-data";
import OrderRequestForm from "../pesan/order-request-form";
import CustomCategoryPicker from "./custom-category-picker";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Desain Custom | Kiki Kreator Jasa Desain",
  description: "Ajukan kebutuhan desain di luar paket dan dapatkan penawaran sesuai ruang lingkup pekerjaan.",
};

type Props = {
  searchParams: Promise<{
    service?: string | string[];
    custom?: string | string[];
  }>;
};

export default async function CustomDesignPage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const selectedSlug = typeof params.service === "string" ? params.service : "";
  const customLabel =
    typeof params.custom === "string" ? params.custom.trim().slice(0, 120) : "";

  let services: DesignService[] = [];
  let catalogError = false;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("design_services")
      .select("id,name,slug,short_description,description,icon_key,sort_order,is_active")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });
    if (error) catalogError = true;
    else services = (data ?? []) as DesignService[];
  } catch {
    catalogError = true;
  }

  if (customLabel.length >= 2) {
    const virtualCustomService: DesignService = {
      id: "",
      name: customLabel,
      slug: "custom-bebas",
      short_description: "Permintaan desain custom di luar paket layanan.",
      description: null,
      icon_key: "sparkles",
      sort_order: 999,
      is_active: true,
    };

    return (
      <OrderRequestForm
        key={`custom:${customLabel}`}
        service={virtualCustomService}
        packages={[]}
        selectedPackageId={null}
        initialMode="custom"
        customCategory={customLabel}
      />
    );
  }

  const service = services.find((item) => item.slug === selectedSlug);
  if (service) {
    return (
      <OrderRequestForm
        key={service.id}
        service={service}
        packages={[]}
        selectedPackageId={null}
        initialMode="custom"
      />
    );
  }

  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <div className={styles.heroIcon}><Sparkles size={25} strokeWidth={1.8} /></div>
          <h1>Desain custom</h1>
          <p>Punya kebutuhan yang tidak sesuai dengan paket tersedia? Ajukan brief desain sesuai kebutuhanmu dan dapatkan penawaran khusus dari tim Kiki Kreator.</p>
        </div>
      </section>

      <div className={styles.layout}>
        <section className={styles.panel}>
          <h2>Ajukan penawaran</h2>
          <p>Pilih kategori yang mendekati atau tulis sendiri jenis desain yang kamu butuhkan. Setelah itu, lengkapi brief, referensi, dan preferensi jadwal.</p>

          {selectedSlug && !catalogError && (
            <div className={styles.notice} role="alert">
              Kategori tersebut sudah tidak tersedia. Silakan pilih kategori lain atau tulis jenis desain sendiri.
            </div>
          )}

          {catalogError && (
            <div className={styles.notice} role="status">
              Daftar kategori belum dapat dimuat, tetapi kamu tetap bisa menuliskan jenis desain custom secara langsung di bawah ini.
            </div>
          )}

          <CustomCategoryPicker services={services} />

          <div className={styles.standard}>
            <span>Ingin menggunakan paket dengan harga tetap?</span>
            <Link href="/jasa-desain/layanan">Lihat semua layanan <ArrowRight size={15} /></Link>
          </div>
        </section>

        <aside className={styles.panel}>
          <h2>Bagaimana prosesnya?</h2>
          <ol className={styles.steps}>
            <li>
              <span className={styles.stepIcon}><ClipboardList size={19} strokeWidth={1.8} /></span>
              <div><strong>Kirim kebutuhan desain</strong><p>Jelaskan hasil, ukuran, jumlah desain, dan referensi yang kamu perlukan.</p></div>
            </li>
            <li>
              <span className={styles.stepIcon}><MessageSquare size={19} strokeWidth={1.8} /></span>
              <div><strong>Diskusi & sepakati harga</strong><p>Admin meninjau brief dan mengonfirmasi harga serta estimasi pengerjaan via WhatsApp.</p></div>
            </li>
            <li>
              <span className={styles.stepIcon}><FileText size={19} strokeWidth={1.8} /></span>
              <div><strong>Terbit invoice & portal proyek</strong><p>Setelah harga disepakati, admin menerbitkan invoice dan akses portal proyek.</p></div>
            </li>
          </ol>
          <div className={styles.priceNote}><strong>Harga menyesuaikan kebutuhan</strong><p>Harga, estimasi pengerjaan, dan ketentuan revisi akan disepakati bersama admin sebelum pembayaran.</p></div>
        </aside>
      </div>
    </div>
  );
}
