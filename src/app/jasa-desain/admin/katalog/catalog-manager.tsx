"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Edit3,
  Layers3,
  LoaderCircle,
  Package,
  Plus,
  Save,
  ToggleLeft,
  ToggleRight,
  X,
} from "lucide-react";
import {
  saveDesignPackage,
  saveDesignService,
  setDesignPackageActive,
  setDesignServiceActive,
  type CatalogActionResult,
  type DesignPackageInput,
  type DesignServiceInput,
} from "./actions";
import type { DesignPackage, DesignService } from "../../catalog-data";
import styles from "./catalog-manager.module.css";
import { pasteFormattedText } from "@/lib/jasa-desain/text-format";

type Props = { services: DesignService[]; packages: DesignPackage[] };
type CatalogTab = "services" | "packages";
type CatalogModal = "service" | "package" | null;

const emptyService = {
  id: "", name: "", slug: "", shortDescription: "", description: "", iconKey: "panels", sortOrder: 0, isActive: true,
};
const emptyPackage = {
  id: "", serviceId: "", name: "", slug: "", description: "", price: "", outputSummary: "", estimatedDays: "3",
  freeRevisionCount: "1", additionalRevisionFee: "0", deliverableFormats: "PNG, JPG", features: "", isFeatured: false,
  sortOrder: 0, isActive: true,
};
const iconOptions = [
  ["panels", "Social media"], ["image", "Poster / gambar"], ["megaphone", "Banner / promosi"], ["palette", "Logo / branding"],
  ["book", "Brosur / katalog"], ["package", "Packaging"], ["mail", "Undangan"], ["boxes", "Lainnya"],
];

export default function CatalogManager({ services, packages }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<CatalogTab>("services");
  const [modal, setModal] = useState<CatalogModal>(null);
  const [serviceForm, setServiceForm] = useState(emptyService);
  const [packageForm, setPackageForm] = useState(emptyPackage);
  const [serviceBusy, setServiceBusy] = useState(false);
  const [packageBusy, setPackageBusy] = useState(false);
  const [feedback, setFeedback] = useState<CatalogActionResult | null>(null);
  const [toggleBusyId, setToggleBusyId] = useState<string | null>(null);

  const activeServices = useMemo(() => services.filter((service) => service.is_active), [services]);

  function openNewService() {
    setServiceForm(emptyService);
    setFeedback(null);
    setModal("service");
  }

  function openNewPackage() {
    setPackageForm({ ...emptyPackage, serviceId: activeServices[0]?.id ?? "" });
    setFeedback(null);
    setModal("package");
  }

  function editService(service: DesignService) {
    setServiceForm({
      id: service.id, name: service.name, slug: service.slug, shortDescription: service.short_description,
      description: service.description, iconKey: service.icon_key, sortOrder: service.sort_order, isActive: service.is_active,
    });
    setFeedback(null);
    setModal("service");
  }

  function editPackage(item: DesignPackage) {
    setPackageForm({
      id: item.id, serviceId: item.service_id, name: item.name, slug: item.slug, description: item.description,
      price: String(item.price), outputSummary: item.output_summary, estimatedDays: String(item.estimated_days),
      freeRevisionCount: String(item.free_revision_count), additionalRevisionFee: String(item.additional_revision_fee ?? 0),
      deliverableFormats: item.deliverable_formats.join(", "), features: item.features.join("\n"), isFeatured: item.is_featured,
      sortOrder: item.sort_order, isActive: item.is_active,
    });
    setFeedback(null);
    setModal("package");
  }

  async function submitService(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServiceBusy(true);
    setFeedback(null);
    const payload: DesignServiceInput = { ...serviceForm, id: serviceForm.id || undefined, sortOrder: Number(serviceForm.sortOrder) };
    try {
      const result = await saveDesignService(payload);
      setFeedback(result);
      if (result.success) {
        setServiceForm(emptyService);
        setModal(null);
        router.refresh();
      }
    } catch {
      setFeedback({ success: false, message: "Terjadi kendala saat menyimpan layanan." });
    } finally {
      setServiceBusy(false);
    }
  }

  async function submitPackage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPackageBusy(true);
    setFeedback(null);
    const payload: DesignPackageInput = {
      id: packageForm.id || undefined, serviceId: packageForm.serviceId, name: packageForm.name, slug: packageForm.slug,
      description: packageForm.description, price: Number(packageForm.price), outputSummary: packageForm.outputSummary,
      estimatedDays: Number(packageForm.estimatedDays), freeRevisionCount: Number(packageForm.freeRevisionCount),
      additionalRevisionFee: Number(packageForm.additionalRevisionFee),
      deliverableFormats: packageForm.deliverableFormats.split(",").map((value) => value.trim()).filter(Boolean),
      features: packageForm.features.split("\n").map((value) => value.trim()).filter(Boolean),
      isFeatured: packageForm.isFeatured, sortOrder: Number(packageForm.sortOrder), isActive: packageForm.isActive,
    };
    try {
      const result = await saveDesignPackage(payload);
      setFeedback(result);
      if (result.success) {
        setPackageForm(emptyPackage);
        setModal(null);
        router.refresh();
      }
    } catch {
      setFeedback({ success: false, message: "Terjadi kendala saat menyimpan paket." });
    } finally {
      setPackageBusy(false);
    }
  }

  async function toggleService(service: DesignService) {
    setToggleBusyId(service.id);
    try {
      const result = await setDesignServiceActive(service.id, !service.is_active);
      setFeedback(result);
      if (result.success) router.refresh();
    } catch {
      setFeedback({ success: false, message: "Status layanan belum dapat diubah." });
    } finally {
      setToggleBusyId(null);
    }
  }

  async function togglePackage(item: DesignPackage) {
    setToggleBusyId(item.id);
    try {
      const result = await setDesignPackageActive(item.id, !item.is_active);
      setFeedback(result);
      if (result.success) router.refresh();
    } catch {
      setFeedback({ success: false, message: "Status paket belum dapat diubah." });
    } finally {
      setToggleBusyId(null);
    }
  }

  const modalBusy = serviceBusy || packageBusy;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div><span className={styles.kicker}>KIKI KREATOR / JASA DESAIN</span><h1>Pengaturan katalog</h1><p>Kelola kategori layanan, paket, dan harga yang tampil untuk konsumen.</p></div>
        <button type="button" className={styles.primaryButton} onClick={tab === "services" ? openNewService : openNewPackage}>
          <Plus size={15}/> {tab === "services" ? "Tambah layanan" : "Tambah paket"}
        </button>
      </header>

      <div className={styles.tabs} role="tablist" aria-label="Pengaturan katalog">
        <button type="button" role="tab" aria-selected={tab === "services"} className={tab === "services" ? styles.activeTab : ""} onClick={() => { setTab("services"); setFeedback(null); }}><Layers3 size={16}/> Kategori layanan <span>{services.length}</span></button>
        <button type="button" role="tab" aria-selected={tab === "packages"} className={tab === "packages" ? styles.activeTab : ""} onClick={() => { setTab("packages"); setFeedback(null); }}><Package size={16}/> Paket & harga <span>{packages.length}</span></button>
      </div>

      {feedback && <div className={`${styles.feedback} ${feedback.success ? styles.success : styles.error}`} role="status">{feedback.success ? <Check size={16}/> : <X size={16}/>} {feedback.message}</div>}

      {tab === "services" ? (
        <section className={styles.listCard}>
          <div className={styles.cardHeading}><div><span className={styles.kicker}>DAFTAR KATALOG</span><h2>Semua layanan</h2><p>Atur layanan yang tersedia pada katalog publik.</p></div><span className={styles.listCount}>{services.length} item</span></div>
          <div className={styles.list}>
            {services.map((service) => <article className={styles.listItem} key={service.id}>
              <div className={styles.itemMain}><span className={styles.itemIcon}><Layers3 size={17}/></span><div><strong>{service.name}</strong><small>/{service.slug}{service.short_description ? ` · ${service.short_description}` : ""}</small></div></div>
              <div className={styles.itemActions}><span className={service.is_active ? styles.statusOn : styles.statusOff}>{service.is_active ? "Aktif" : "Nonaktif"}</span><button type="button" onClick={() => editService(service)} aria-label={`Edit ${service.name}`}><Edit3 size={15}/></button><button type="button" disabled={toggleBusyId === service.id} onClick={() => toggleService(service)} aria-label={service.is_active ? "Nonaktifkan" : "Aktifkan"}>{toggleBusyId === service.id ? <LoaderCircle size={15} className="animate-spin"/> : service.is_active ? <ToggleRight size={19}/> : <ToggleLeft size={19}/>}</button></div>
            </article>)}
            {services.length === 0 && <p className={styles.empty}>Belum ada kategori layanan. Klik Tambah layanan untuk membuat kategori pertama.</p>}
          </div>
        </section>
      ) : (
        <section className={styles.listCard}>
          <div className={styles.cardHeading}><div><span className={styles.kicker}>DAFTAR PAKET</span><h2>Semua paket harga</h2><p>Kelola harga, output, estimasi pengerjaan, dan ketentuan revisi.</p></div><span className={styles.listCount}>{packages.length} item</span></div>
          <div className={styles.list}>
            {packages.map((item) => {
              const service = services.find((entry) => entry.id === item.service_id);
              return <article className={styles.listItem} key={item.id}>
                <div className={styles.itemMain}><span className={styles.itemIcon}><Package size={17}/></span><div><strong>{item.name}</strong><small>{service?.name ?? "Layanan"} · Rp{Number(item.price).toLocaleString("id-ID")} · {item.estimated_days} hari kerja · {item.free_revision_count} revisi gratis</small></div></div>
                <div className={styles.itemActions}><span className={item.is_active ? styles.statusOn : styles.statusOff}>{item.is_active ? "Aktif" : "Nonaktif"}</span><button type="button" onClick={() => editPackage(item)} aria-label={`Edit ${item.name}`}><Edit3 size={15}/></button><button type="button" disabled={toggleBusyId === item.id} onClick={() => togglePackage(item)} aria-label={item.is_active ? "Nonaktifkan" : "Aktifkan"}>{toggleBusyId === item.id ? <LoaderCircle size={15} className="animate-spin"/> : item.is_active ? <ToggleRight size={19}/> : <ToggleLeft size={19}/>}</button></div>
              </article>;
            })}
            {packages.length === 0 && <p className={styles.empty}>Belum ada paket. Klik Tambah paket untuk membuat paket harga pertama.</p>}
          </div>
        </section>
      )}

      {modal === "service" && <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !modalBusy) setModal(null); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="service-modal-title" className={styles.modal}>
          <header className={styles.modalHeader}><div><span className={styles.kicker}>{serviceForm.id ? "UBAH KATEGORI" : "KATEGORI BARU"}</span><h2 id="service-modal-title">{serviceForm.id ? "Edit layanan" : "Tambah layanan"}</h2><p>Lengkapi informasi layanan yang akan ditampilkan di katalog.</p></div><button type="button" disabled={modalBusy} onClick={() => setModal(null)} aria-label="Tutup modal"><X size={18}/></button></header>
          <form onSubmit={submitService} className={styles.form}>
            <label>Nama layanan<input required value={serviceForm.name} onChange={(event) => setServiceForm({ ...serviceForm, name: event.target.value })} placeholder="Contoh: Social Media Design"/></label>
            <label>Slug<input value={serviceForm.slug} onChange={(event) => setServiceForm({ ...serviceForm, slug: event.target.value })} placeholder="social-media-design (otomatis dari nama jika kosong)"/></label>
            <label>Deskripsi singkat<input maxLength={180} value={serviceForm.shortDescription} onChange={(event) => setServiceForm({ ...serviceForm, shortDescription: event.target.value })} placeholder="Ringkasan yang tampil di katalog"/></label>
            <label>Deskripsi lengkap<textarea rows={4} value={serviceForm.description} onChange={(event) => setServiceForm({ ...serviceForm, description: event.target.value })} onPaste={(event) => pasteFormattedText(event, serviceForm.description, (value) => setServiceForm((old) => ({ ...old, description: value })), 3000)} placeholder="Jelaskan ruang lingkup layanan."/><small className={styles.pasteHelp}>Nomor, bullet, dan paragraf dari teks yang ditempel akan dipertahankan.</small></label>
            <div className={styles.twoFields}><label>Ikon<select value={serviceForm.iconKey} onChange={(event) => setServiceForm({ ...serviceForm, iconKey: event.target.value })}>{iconOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label>Urutan<input type="number" min="0" value={serviceForm.sortOrder} onChange={(event) => setServiceForm({ ...serviceForm, sortOrder: Number(event.target.value) })}/></label></div>
            <label className={styles.checkLabel}><input type="checkbox" checked={serviceForm.isActive} onChange={(event) => setServiceForm({ ...serviceForm, isActive: event.target.checked })}/> Tampilkan di katalog publik</label>
            <div className={styles.modalFooter}><button type="button" className={styles.cancelButton} disabled={serviceBusy} onClick={() => setModal(null)}>Batal</button><button className={styles.submitButton} type="submit" disabled={serviceBusy}>{serviceBusy ? <LoaderCircle size={15} className="animate-spin"/> : <Save size={15}/>} {serviceBusy ? "Menyimpan..." : serviceForm.id ? "Simpan perubahan" : "Tambah layanan"}</button></div>
            {feedback && !feedback.success && <p role="status" className={styles.modalError}>{feedback.message}</p>}
          </form>
        </section>
      </div>}

      {modal === "package" && <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !modalBusy) setModal(null); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="package-modal-title" className={`${styles.modal} ${styles.packageModal}`}>
          <header className={styles.modalHeader}><div><span className={styles.kicker}>{packageForm.id ? "UBAH PAKET" : "PAKET BARU"}</span><h2 id="package-modal-title">{packageForm.id ? "Edit paket harga" : "Tambah paket harga"}</h2><p>Atur harga dan ketentuan paket untuk satu kategori layanan.</p></div><button type="button" disabled={modalBusy} onClick={() => setModal(null)} aria-label="Tutup modal"><X size={18}/></button></header>
          {activeServices.length === 0 ? <p className={styles.empty}>Aktifkan atau buat kategori layanan terlebih dahulu.</p> : <form onSubmit={submitPackage} className={styles.form}>
            <label>Kategori layanan<select required value={packageForm.serviceId} onChange={(event) => setPackageForm({ ...packageForm, serviceId: event.target.value })}><option value="">Pilih layanan</option>{services.map((service) => <option value={service.id} key={service.id}>{service.name}{service.is_active ? "" : " (Nonaktif)"}</option>)}</select></label>
            <div className={styles.twoFields}><label>Nama paket<input required value={packageForm.name} onChange={(event) => setPackageForm({ ...packageForm, name: event.target.value })} placeholder="Basic / Standard / Premium"/></label><label>Slug paket<input value={packageForm.slug} onChange={(event) => setPackageForm({ ...packageForm, slug: event.target.value })} placeholder="Kosongkan untuk dibuat otomatis"/></label></div>
            <label>Deskripsi<textarea rows={3} value={packageForm.description} onChange={(event) => setPackageForm({ ...packageForm, description: event.target.value })} onPaste={(event) => pasteFormattedText(event, packageForm.description, (value) => setPackageForm((old) => ({ ...old, description: value })), 2000)} placeholder="Penjelasan singkat paket."/><small className={styles.pasteHelp}>Nomor, bullet, dan paragraf dari teks yang ditempel akan dipertahankan.</small></label>
            <div className={styles.twoFields}><label>Harga (Rupiah)<input required type="number" min="0" step="1" value={packageForm.price} onChange={(event) => setPackageForm({ ...packageForm, price: event.target.value })} placeholder="Contoh: 150000"/></label><label>Ringkasan output<input required value={packageForm.outputSummary} onChange={(event) => setPackageForm({ ...packageForm, outputSummary: event.target.value })} placeholder="Contoh: 3 desain feed"/></label></div>
            <div className={styles.twoFields}><label>Estimasi (hari kerja)<input required type="number" min="1" max="365" value={packageForm.estimatedDays} onChange={(event) => setPackageForm({ ...packageForm, estimatedDays: event.target.value })}/></label><label>Revisi gratis<input required type="number" min="0" max="50" value={packageForm.freeRevisionCount} onChange={(event) => setPackageForm({ ...packageForm, freeRevisionCount: event.target.value })}/></label></div>
            <div className={styles.twoFields}><label>Biaya setiap revisi tambahan (Rupiah)<input required type="number" min="0" step="1" value={packageForm.additionalRevisionFee} onChange={(event) => setPackageForm({ ...packageForm, additionalRevisionFee: event.target.value })} placeholder="Contoh: 25000"/></label><label>Format file (pisahkan koma)<input value={packageForm.deliverableFormats} onChange={(event) => setPackageForm({ ...packageForm, deliverableFormats: event.target.value })} placeholder="PNG, JPG, PDF"/></label></div>
            <label>Fitur paket (satu fitur per baris)<textarea rows={5} value={packageForm.features} onChange={(event) => setPackageForm({ ...packageForm, features: event.target.value })} onPaste={(event) => pasteFormattedText(event, packageForm.features, (value) => setPackageForm((old) => ({ ...old, features: value })), 3000)} placeholder={"Desain sesuai brief\nFile resolusi tinggi\nFile siap unggah"}/><small className={styles.pasteHelp}>Tempel satu fitur per baris. Nomor dan bullet akan dipertahankan.</small></label>
            <div className={styles.twoFields}><label>Urutan<input type="number" min="0" value={packageForm.sortOrder} onChange={(event) => setPackageForm({ ...packageForm, sortOrder: Number(event.target.value) })}/></label><label className={styles.checkLabel}><input type="checkbox" checked={packageForm.isFeatured} onChange={(event) => setPackageForm({ ...packageForm, isFeatured: event.target.checked })}/> Tandai pilihan</label></div>
            <label className={styles.checkLabel}><input type="checkbox" checked={packageForm.isActive} onChange={(event) => setPackageForm({ ...packageForm, isActive: event.target.checked })}/> Tampilkan di katalog publik</label>
            <div className={styles.modalFooter}><button type="button" className={styles.cancelButton} disabled={packageBusy} onClick={() => setModal(null)}>Batal</button><button className={styles.submitButton} type="submit" disabled={packageBusy}>{packageBusy ? <LoaderCircle size={15} className="animate-spin"/> : <Save size={15}/>} {packageBusy ? "Menyimpan..." : packageForm.id ? "Simpan perubahan" : "Tambah paket"}</button></div>
            {feedback && !feedback.success && <p role="status" className={styles.modalError}>{feedback.message}</p>}
          </form>}
        </section>
      </div>}
    </main>
  );
}
