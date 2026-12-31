import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, ClipboardList, FileText, MessageSquare, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { DesignService } from "../catalog-data";
import OrderRequestForm from "../pesan/order-request-form";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Desain Custom | Kiki Kreator Jasa Desain",
  description: "Ajukan kebutuhan desain di luar paket dan dapatkan penawaran sesuai ruang lingkup pekerjaan.",
};

type Props = { searchParams: Promise<{ service?: string | string[] }> };

export default async function CustomDesignPage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const selectedSlug = typeof params.service === "string" ? params.service : "";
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
          <p>Pilih kategori yang paling mendekati kebutuhanmu. Setelah itu, lengkapi brief, referensi, dan preferensi jadwal.</p>

          {selectedSlug && !catalogError && <div className={styles.notice} role="alert">Kategori tersebut sudah tidak tersedia. Silakan pilih kategori lain.</div>}

          {services.length > 0 ? (
            <form method="get" action="/jasa-desain/desain-custom" className={styles.form}>
              <label htmlFor="custom-service">Kategori desain <span>*</span></label>
              <select name="service" id="custom-service" required defaultValue="">
                <option value="" disabled>Pilih kategori desain</option>
                {services.map((item) => <option value={item.slug} key={item.id}>{item.name}</option>)}
              </select>
              <button type="submit" className={styles.button}>Isi brief desain <ArrowRight size={17} /></button>
            </form>
          ) : (
            <div className={styles.notice} role="status">{catalogError ? "Kategori belum dapat dimuat. Silakan coba kembali nanti." : "Belum ada kategori layanan yang aktif."}</div>
          )}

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
              <div><strong>Terima penawaran</strong><p>Admin meninjau brief dan mengonfirmasi harga serta estimasi waktu pengerjaan.</p></div>
            </li>
            <li>
              <span className={styles.stepIcon}><FileText size={19} strokeWidth={1.8} /></span>
              <div><strong>Konfirmasi pesanan</strong><p>Setelah disepakati, admin menerbitkan invoice dan akses portal proyek.</p></div>
            </li>
          </ol>
          <div className={styles.priceNote}><strong>Harga menyesuaikan kebutuhan</strong><p>Harga, estimasi pengerjaan, dan ketentuan revisi akan dikonfirmasi admin sebelum pembayaran.</p></div>
        </aside>
      </div>
    </div>
  );
}
