"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  BookImage,
  Image as ImageIcon,
  Mail,
  Megaphone,
  Package,
  Palette,
  PanelsTopLeft,
  Search,
  Shapes,
  Sparkles,
  X,
} from "lucide-react";
import {
  formatIDR,
  type DesignPackage,
  type DesignService,
} from "./catalog-data";
import styles from "./service-catalog.module.css";

type Props = {
  services: DesignService[];
  packages: DesignPackage[];
  databaseReady: boolean;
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

export default function ServiceCatalog({ services, packages, databaseReady }: Props) {
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("Semua");

  const filters = useMemo(
    () => ["Semua", ...services.map((service) => service.name)],
    [services],
  );

  const visibleServices = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("id-ID");
    return services.filter((service) => {
      const matchesFilter = activeFilter === "Semua" || service.name === activeFilter;
      const matchesSearch =
        !query ||
        service.name.toLocaleLowerCase("id-ID").includes(query) ||
        service.short_description.toLocaleLowerCase("id-ID").includes(query);
      return matchesFilter && matchesSearch;
    });
  }, [services, search, activeFilter]);

  const packageStats = useMemo(() => {
    const result = new Map<string, { count: number; lowestPrice: number | null }>();
    for (const item of packages) {
      const current = result.get(item.service_id) ?? { count: 0, lowestPrice: null };
      const price = Number(item.price);
      result.set(item.service_id, {
        count: current.count + 1,
        lowestPrice: Number.isFinite(price)
          ? current.lowestPrice === null ? price : Math.min(current.lowestPrice, price)
          : current.lowestPrice,
      });
    }
    return result;
  }, [packages]);

  return (
    <div className={styles.page}>
      <section className={styles.heading}>
        <div>
          <span className={styles.kicker}>KATALOG JASA DESAIN</span>
          <h1>Pilih layanan desain</h1>
          <p>Temukan layanan yang sesuai dengan kebutuhanmu.</p>
        </div>
        <div className={styles.total}>
          <strong>{services.length.toString().padStart(2, "0")}</strong>
          <span>layanan tersedia</span>
        </div>
      </section>

      <section className={styles.toolbar} aria-label="Pencarian layanan">
        <label className={styles.searchBox}>
          <Search size={18} />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari layanan desain..."
            aria-label="Cari layanan desain"
          />
          {search && (
            <button type="button" onClick={() => setSearch("")} aria-label="Hapus pencarian">
              <X size={16} />
            </button>
          )}
        </label>
        <span className={styles.resultCount}>{visibleServices.length} layanan</span>
      </section>

      <div className={styles.filters} aria-label="Filter kategori layanan">
        {filters.map((filter) => (
          <button
            type="button"
            key={filter}
            onClick={() => setActiveFilter(filter)}
            className={activeFilter === filter ? styles.filterActive : ""}
          >
            {filter}
          </button>
        ))}
      </div>

      <section className={styles.catalog} id="katalog">
        {visibleServices.length ? (
          <div className={styles.grid}>
            {visibleServices.map((service, index) => {
              const Icon = iconMap[service.icon_key as keyof typeof iconMap] ?? Sparkles;
              const stats = packageStats.get(service.id) ?? { count: 0, lowestPrice: null };

              return (
                <Link
                  href={`/jasa-desain/layanan/${service.slug}`}
                  className={styles.card}
                  key={service.id}
                >
                  <div className={styles.cardTop}>
                    <span className={styles.iconWrap}><Icon size={22} strokeWidth={1.8} /></span>
                    <span className={styles.number}>{String(index + 1).padStart(2, "0")}</span>
                  </div>
                  <div className={styles.cardBody}>
                    <h2>{service.name}</h2>
                    <p>{service.short_description}</p>
                  </div>
                  <div className={styles.cardBottom}>
                    <div className={styles.priceInfo}>
                      {stats.count > 0 && stats.lowestPrice !== null ? (
                        <>
                          <small>Mulai dari</small>
                          <strong>{formatIDR(stats.lowestPrice)}</strong>
                        </>
                      ) : (
                        <>
                          <small>Paket dan harga</small>
                          <strong className={styles.notSet}>Belum tersedia</strong>
                        </>
                      )}
                    </div>
                    <span className={styles.cardArrow} aria-label={`Lihat ${service.name}`}>
                      <ArrowUpRight size={18} />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className={styles.empty}>
            <span><Search size={22} /></span>
            <strong>Layanan tidak ditemukan</strong>
            <p>Coba gunakan kata kunci atau kategori lain.</p>
            <button type="button" onClick={() => { setSearch(""); setActiveFilter("Semua"); }}>
              Reset pencarian
            </button>
          </div>
        )}
      </section>

      {!databaseReady && (
        <div className={styles.databaseNote}>
          <span />
          Menampilkan kategori dasar. Paket dan harga akan muncul setelah katalog database diaktifkan.
        </div>
      )}

      <footer className={styles.footer}>
        <span>© {new Date().getFullYear()} Kiki Kreator</span>
        <span>Jasa Desain</span>
      </footer>
    </div>
  );
}
