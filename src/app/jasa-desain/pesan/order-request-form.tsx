"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileImage,
  Info,
  LoaderCircle,
  MessageCircle,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { formatIDR, type DesignPackage, type DesignService } from "../catalog-data";
import { createClient as createBrowserSupabaseClient } from "@/lib/supabase/client";
import styles from "./order-request-form.module.css";
import { pasteFormattedText } from "@/lib/jasa-desain/text-format";
import AvailabilityCalendarModal from "./availability-calendar-modal";

type Props = {
  service: DesignService;
  packages: DesignPackage[];
  selectedPackageId: string | null;
  initialMode: "fixed" | "custom";
  customCategory?: string;
};

type Field = {
  key: string;
  label: string;
  placeholder: string;
  required?: boolean;
  type?: "text" | "textarea" | "select" | "number" | "date" | "url";
  options?: string[];
  min?: number;
  max?: number;
};

type SuccessState = { requestNo: string; message: string; whatsappUrl: string };

const ADMIN_WHATSAPP_NUMBER = "6281270885153";
const MAX_REFERENCE_FILES = 5;
const MAX_REFERENCE_FILE_SIZE = 10 * 1024 * 1024;
const MAX_REFERENCE_TOTAL_SIZE = 25 * 1024 * 1024;
const ALLOWED_REFERENCE_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

const briefFields: Record<string, Field[]> = {
  "social-media-design": [
    { key: "platform", label: "Platform media sosial", placeholder: "Pilih platform", type: "select", options: ["Instagram", "TikTok", "Facebook", "LinkedIn", "YouTube", "Lainnya"], required: true },
    { key: "content_type", label: "Format konten", placeholder: "Pilih format", type: "select", options: ["Feed tunggal", "Instagram Story", "Carousel", "Cover Reels", "Konten promosi", "Lainnya"], required: true },
    { key: "content_theme", label: "Tema atau tujuan konten", placeholder: "Jelaskan tema, tujuan, dan pesan utama konten. Satu poin dapat ditulis pada baris tersendiri.", type: "textarea", required: true },
    { key: "content", label: "Teks dan informasi yang wajib dicantumkan", placeholder: "Tuliskan headline, isi, harga, CTA, kontak, atau materi lain yang harus masuk ke desain.", type: "textarea", required: true },
    { key: "visual_style", label: "Gaya visual yang diinginkan", placeholder: "Pilih gaya visual", type: "select", options: ["Minimalis", "Modern", "Elegan", "Playful", "Korporat", "Premium", "Bebas / mengikuti referensi", "Lainnya / tulis sendiri"] },
    { key: "visual_style_custom", label: "Gaya visual sendiri atau detail tambahan (opsional)", placeholder: "Contoh: editorial minimalis, warm vintage, earthy, clean layout, atau tuliskan gaya yang kamu inginkan.", type: "textarea" },
    { key: "brand_colors", label: "Warna atau identitas brand", placeholder: "Sebutkan kode warna atau warna utama brand..." },
  ],
  "poster-flyer": [
    { key: "event_name", label: "Nama acara atau kampanye", placeholder: "Nama kegiatan / kampanye", required: true },
    { key: "event_type", label: "Jenis kebutuhan", placeholder: "Pilih jenis", type: "select", options: ["Poster acara", "Flyer promosi", "Poster edukasi", "Pengumuman", "Kampanye", "Lainnya"], required: true },
    { key: "event_datetime", label: "Tanggal dan waktu acara", placeholder: "Pilih tanggal", type: "date" },
    { key: "venue", label: "Lokasi atau media publikasi", placeholder: "Lokasi acara atau media tempat poster digunakan" },
    { key: "size", label: "Ukuran desain", placeholder: "A4, A3, 1080 × 1350 px, atau ukuran khusus" },
    { key: "content", label: "Informasi wajib dicantumkan", placeholder: "Judul, narasumber, jadwal, kontak, sponsor, CTA, dan informasi lain.", type: "textarea", required: true },
  ],
  "banner-spanduk": [
    { key: "media_type", label: "Jenis media", placeholder: "Pilih media", type: "select", options: ["Banner digital", "Spanduk", "Backdrop", "X-Banner / Roll Banner", "Billboard", "Lainnya"], required: true },
    { key: "size", label: "Ukuran final", placeholder: "Contoh: 3 × 1 meter", required: true },
    { key: "orientation", label: "Orientasi", placeholder: "Pilih orientasi", type: "select", options: ["Horizontal", "Vertikal", "Persegi", "Menyesuaikan ukuran"] },
    { key: "placement", label: "Lokasi penggunaan", placeholder: "Indoor, outdoor, media sosial, dan sebagainya" },
    { key: "content", label: "Teks dan informasi desain", placeholder: "Tuliskan seluruh teks, logo, kontak, dan elemen yang harus tampil.", type: "textarea", required: true },
  ],
  "logo-branding": [
    { key: "brand_name", label: "Nama brand", placeholder: "Nama usaha atau brand", required: true },
    { key: "industry", label: "Bidang usaha", placeholder: "Kuliner, fashion, teknologi, pendidikan...", required: true },
    { key: "target_market", label: "Target konsumen", placeholder: "Contoh: remaja, keluarga, profesional..." },
    { key: "brand_personality", label: "Karakter brand", placeholder: "Pilih karakter", type: "select", options: ["Profesional", "Ramah", "Premium", "Modern", "Minimalis", "Ceria", "Klasik", "Lainnya"], required: true },
    { key: "brand_story", label: "Cerita atau nilai utama brand", placeholder: "Jelaskan makna, visi, atau pesan yang ingin disampaikan.", type: "textarea" },
    { key: "visual_preference", label: "Preferensi visual dan warna", placeholder: "Simbol, tipografi, warna, atau gaya yang disukai.", type: "textarea" },
    { key: "avoid_style", label: "Hal yang tidak diinginkan", placeholder: "Warna, simbol, atau gaya yang perlu dihindari" },
  ],
  "brosur-katalog": [
    { key: "format", label: "Format materi", placeholder: "Pilih format", type: "select", options: ["Brosur satu lembar", "Brosur lipat dua", "Brosur lipat tiga", "Katalog digital", "Katalog cetak", "Company profile", "Lainnya"], required: true },
    { key: "page_count", label: "Jumlah halaman / sisi", placeholder: "Contoh: 4 halaman", type: "number", min: 1, max: 200 },
    { key: "size", label: "Ukuran", placeholder: "A4, A5, square, atau ukuran khusus" },
    { key: "products", label: "Produk atau layanan yang ditampilkan", placeholder: "Daftar produk, layanan, atau kategori yang akan dimasukkan.", type: "textarea", required: true },
    { key: "content", label: "Materi dan susunan informasi", placeholder: "Deskripsi, harga, kontak, alamat, dan informasi lainnya.", type: "textarea" },
  ],
  "packaging-label": [
    { key: "product_name", label: "Nama produk", placeholder: "Nama produk", required: true },
    { key: "packaging_type", label: "Jenis kemasan", placeholder: "Pilih jenis kemasan", type: "select", options: ["Label botol", "Standing pouch", "Box / kotak", "Paper cup", "Sachet", "Stiker", "Lainnya"], required: true },
    { key: "dimensions", label: "Ukuran kemasan", placeholder: "Lebar × tinggi × sisi / diameter" },
    { key: "product_details", label: "Informasi produk", placeholder: "Jenis produk, varian, berat bersih, dan deskripsi.", type: "textarea", required: true },
    { key: "mandatory_info", label: "Informasi wajib pada kemasan", placeholder: "Komposisi, cara penggunaan, kontak, kode produksi, dan lainnya.", type: "textarea", required: true },
    { key: "print_specification", label: "Kebutuhan cetak", placeholder: "Bahan, finishing, dieline, atau spesifikasi percetakan jika tersedia." },
  ],
  "undangan-digital": [
    { key: "event_type", label: "Jenis acara", placeholder: "Pilih jenis acara", type: "select", options: ["Pernikahan", "Ulang tahun", "Aqiqah", "Khitanan", "Syukuran", "Acara resmi", "Lainnya"], required: true },
    { key: "hosts", label: "Nama pihak yang dicantumkan", placeholder: "Nama pasangan / penyelenggara", required: true },
    { key: "event_date", label: "Tanggal acara", placeholder: "Pilih tanggal", type: "date", required: true },
    { key: "event_time", label: "Waktu acara", placeholder: "Contoh: 10.00 WIB" },
    { key: "event_location", label: "Lokasi acara", placeholder: "Nama gedung, alamat, atau tempat acara", required: true },
    { key: "map_url", label: "Tautan Google Maps", placeholder: "https://maps.google.com/...", type: "url" },
    { key: "additional_content", label: "Informasi tambahan", placeholder: "Dress code, RSVP, rekening, susunan acara, dan lainnya.", type: "textarea" },
  ],
};

function localToday() {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

function formatFileSize(size: number) {
  return size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export default function OrderRequestForm({ service, packages, selectedPackageId, initialMode, customCategory }: Props) {
  const pricingMode = initialMode;
  const isCustom = pricingMode === "custom";
  const [packageId, setPackageId] = useState(selectedPackageId ?? packages[0]?.id ?? "");
  const [customerName, setCustomerName] = useState("");
  const [customerCity, setCustomerCity] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [preferredStartDate, setPreferredStartDate] = useState("");
  const [preferredCompletionDate, setPreferredCompletionDate] = useState("");
  const [brief, setBrief] = useState<Record<string, string>>({});
  const [references, setReferences] = useState("");
  const [referenceFiles, setReferenceFiles] = useState<File[]>([]);
  const [notes, setNotes] = useState("");
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState<SuccessState | null>(null);

  const selectedPackage = useMemo(
    () => packages.find((item) => item.id === packageId) ?? null,
    [packages, packageId],
  );
  const isFreeCustom = isCustom && Boolean(customCategory?.trim() || !service.id);
  const resolvedServiceName = (customCategory?.trim() || service.name).trim();
  const categoryFields: Field[] = isFreeCustom
    ? [
        { key: "purpose", label: "Tujuan & target desain", placeholder: "Jelaskan desain ini untuk keperluan apa dan siapa target audiensnya.", required: true, type: "textarea" as const },
        { key: "content", label: "Teks & informasi yang wajib dicantumkan", placeholder: "Tuliskan judul, harga, kontak, CTA, atau elemen lain yang harus masuk ke desain.", type: "textarea" as const },
        { key: "visual_style", label: "Gaya visual & warna yang diinginkan (opsional)", placeholder: "Contoh: minimalis, modern, elegan, warna brand tertentu, atau mengikuti referensi.", type: "text" as const },
      ]
    : briefFields[service.slug] ?? [
        { key: "purpose", label: "Tujuan desain", placeholder: "Jelaskan kebutuhan desainmu.", required: true, type: "textarea" as const },
        { key: "content", label: "Materi desain", placeholder: "Teks, informasi, dan elemen yang harus dicantumkan.", type: "textarea" as const },
      ];
  const fields: Field[] = isCustom
    ? [
        { key: "kebutuhan_custom", label: isFreeCustom ? "Rincian kebutuhan desain" : "Rincian kebutuhan di luar paket", placeholder: "Contoh: jumlah desain, ukuran atau variasi khusus, format file akhir, dan hasil yang diharapkan.", type: "textarea", required: true },
        ...categoryFields,
      ]
    : categoryFields;

  function addReferenceFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!selected.length) return;
    const next = [...referenceFiles, ...selected];
    if (next.length > MAX_REFERENCE_FILES) {
      setError(`Maksimal ${MAX_REFERENCE_FILES} file referensi.`);
      return;
    }
    const invalidType = selected.find((file) => !ALLOWED_REFERENCE_TYPES.includes(file.type));
    if (invalidType) {
      setError(`Format ${invalidType.name} tidak didukung. Gunakan JPG, PNG, WEBP, atau PDF.`);
      return;
    }
    const oversized = selected.find((file) => file.size < 1 || file.size > MAX_REFERENCE_FILE_SIZE);
    if (oversized) {
      setError(`Ukuran setiap file maksimal 10 MB: ${oversized.name}.`);
      return;
    }
    const totalSize = next.reduce((total, file) => total + file.size, 0);
    if (totalSize > MAX_REFERENCE_TOTAL_SIZE) {
      setError("Total ukuran semua file referensi maksimal 25 MB.");
      return;
    }
    setError("");
    setReferenceFiles(next);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!consent) {
      setError("Konfirmasi penggunaan data dan materi desain terlebih dahulu.");
      return;
    }
    if (isCustom && !brief.kebutuhan_custom?.trim()) {
      setError("Jelaskan rincian kebutuhan desain custom terlebih dahulu.");
      return;
    }
    if (pricingMode === "fixed" && !packageId) {
      setError("Pilih paket layanan terlebih dahulu.");
      return;
    }
    setSubmitting(true);
    setError("");
    let uploadBatchId: string | null = null;

    try {
      let uploadedReferences: { path: string; originalName: string; mimeType: string; fileSize: number }[] = [];
      if (referenceFiles.length) {
        const prepareResponse = await fetch("/api/jasa-desain/order-uploads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            files: referenceFiles.map((file) => ({ name: file.name, type: file.type, size: file.size })),
          }),
        });
        const preparePayload = await prepareResponse.json();
        if (!prepareResponse.ok) throw new Error(preparePayload.error || "Sesi unggah referensi gagal dibuat.");
        uploadBatchId = preparePayload.batchId as string;
        const uploads = preparePayload.uploads as { path: string; token: string; originalName: string; mimeType: string; fileSize: number }[];
        if (!uploadBatchId || !Array.isArray(uploads) || uploads.length !== referenceFiles.length) {
          throw new Error("Sesi unggah referensi tidak lengkap. Silakan coba kembali.");
        }

        const supabase = createBrowserSupabaseClient();
        uploadedReferences = await Promise.all(uploads.map(async (upload, index) => {
          const file = referenceFiles[index];
          const { error: uploadError } = await supabase.storage
            .from("design-project-private")
            .uploadToSignedUrl(upload.path, upload.token, file, { contentType: file.type, upsert: false });
          if (uploadError) throw new Error(`File ${file.name} gagal diunggah. Periksa koneksi lalu coba kembali.`);
          return {
            path: upload.path,
            originalName: upload.originalName,
            mimeType: upload.mimeType,
            fileSize: upload.fileSize,
          };
        }));
      }

      const response = await fetch("/api/jasa-desain/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: service.id || null,
          customCategory: isFreeCustom ? resolvedServiceName : null,
          packageId: pricingMode === "fixed" ? packageId : null,
          pricingMode,
          customerName,
          customerCity,
          whatsapp,
          email,
          businessName,
          preferredStartDate,
          brief: {
            ...brief,
            preferred_completion_date: preferredCompletionDate,
            additional_notes: notes,
          },
          referenceLinks: references.split(/\n|,/).map((item) => item.trim()).filter(Boolean),
          referenceUploads: uploadedReferences,
          uploadBatchId,
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Pesanan belum dapat dikirim.");

      const packageName = pricingMode === "custom" ? "Penawaran khusus (desain custom)" : selectedPackage?.name ?? "Paket pilihan";
      const message = [
        "Halo Admin Kiki Kreator, saya ingin mengonfirmasi permintaan jasa desain yang baru saya kirim melalui website.",
        "",
        `Nama: ${customerName}`,
        `Domisili: ${customerCity}`,
        `WhatsApp: ${whatsapp}`,
        `Layanan: ${resolvedServiceName}`,
        `Paket: ${packageName}`,
        `Nomor permintaan: ${payload.requestNo}`,
        "",
        "Mohon bantu periksa permintaan dan brief desain saya. Terima kasih.",
      ].join("\n");
      const whatsappUrl = `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
      setSuccess({ requestNo: payload.requestNo, message: payload.message, whatsappUrl });
    } catch (submitError) {
      if (uploadBatchId) {
        await fetch("/api/jasa-desain/order-uploads", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ batchId: uploadBatchId }),
        }).catch(() => undefined);
      }
      setError(submitError instanceof Error ? submitError.message : "Terjadi kendala saat mengirim pesanan.");
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div className={styles.successWrap}>
        <div className={styles.successCard}>
          <span className={styles.successIcon}><CheckCircle2 size={30} /></span>
          <span className={styles.kicker}>PERMINTAAN TERKIRIM</span>
          <h1>Brief desain berhasil dikirim.</h1>
          <p>{success.message}</p>
          <div className={styles.requestCode}>
            <small>Nomor referensi permintaan</small>
            <strong>{success.requestNo}</strong>
          </div>
          <div className={styles.notice}>
            <Info size={16} />
            <span>Nomor ini hanya untuk konfirmasi awal, bukan kode proyek. Kode proyek baru diterbitkan ketika admin menyetujui pesanan dan menerbitkan invoice awal.</span>
          </div>
          <div className={styles.successActions}>
            <a href={success.whatsappUrl} target="_blank" rel="noopener noreferrer" className={styles.whatsappButton}>
              <MessageCircle size={17} /> Konfirmasi pesanan ke Admin
            </a>
            <Link href={isCustom ? "/jasa-desain/desain-custom" : "/jasa-desain/layanan"} className={styles.secondaryButton}>{isCustom ? "Kembali ke desain custom" : "Kembali ke katalog"} <ArrowRight size={15} /></Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <Link href={isCustom ? "/jasa-desain/desain-custom" : `/jasa-desain/layanan/${service.slug}`} className={styles.back}><ArrowLeft size={15} /> {isCustom ? "Pilih kategori lain" : "Kembali ke detail layanan"}</Link>
      <div className={styles.heading}>
        <div>
          <span className={styles.kicker}>{isCustom ? "PENAWARAN KHUSUS" : "FORM PEMESANAN"}</span>
          <h1>{isCustom ? `Desain custom · ${resolvedServiceName}` : service.name}</h1>
        </div>
      </div>

      <form onSubmit={submit} className={styles.formLayout}>
        <div className={styles.formMain}>
          <section className={styles.formCard}>
            <div className={styles.sectionTitle}><span>01</span><div><h2>{isCustom ? "Penawaran khusus" : "Pilih paket layanan"}</h2></div></div>
            {pricingMode === "fixed" ? (
              packages.length ? (
                <div className={styles.packageOptions}>
                  {packages.map((item) => (
                    <label key={item.id} className={`${styles.packageOption} ${packageId === item.id ? styles.packageSelected : ""}`}>
                      <input type="radio" name="package" value={item.id} checked={packageId === item.id} onChange={() => setPackageId(item.id)} />
                      <span><strong>{item.name}</strong><small>{item.output_summary} · {item.estimated_days} hari kerja · {item.free_revision_count} revisi gratis</small></span>
                      <b>{formatIDR(item.price)}</b>
                    </label>
                  ))}
                </div>
              ) : (
                <div className={styles.customNotice}><Info size={16} /><span>Belum ada paket harga aktif. Silakan gunakan menu Desain custom untuk mengajukan penawaran.</span></div>
              )
            ) : (
              <div className={styles.customNotice}><Info size={16} /><span>Admin akan memeriksa ruang lingkup desain dan mengirimkan penawaran harga sebelum invoice awal diterbitkan.</span></div>
            )}
          </section>

          <section className={styles.formCard}>
            <div className={styles.sectionTitle}><span>02</span><div><h2>Data diri pemesan</h2></div></div>
            <div className={styles.twoColumns}>
              <label className={styles.field}><span>Nama lengkap <b>*</b></span><input value={customerName} onChange={(event) => setCustomerName(event.target.value)} required minLength={2} maxLength={120} placeholder="Nama pemesan" autoComplete="name" /></label>
              <label className={styles.field}><span>Nomor WhatsApp <b>*</b></span><input type="tel" value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)} required minLength={9} maxLength={24} inputMode="tel" placeholder="08xxxxxxxxxx" autoComplete="tel" /></label>
              <label className={styles.field}><span>Asal / domisili <b>*</b></span><input value={customerCity} onChange={(event) => setCustomerCity(event.target.value)} required maxLength={100} placeholder="Kota atau kabupaten" autoComplete="address-level2" /></label>
              <label className={styles.field}><span>Email (opsional)</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={160} placeholder="nama@email.com" autoComplete="email" /></label>
              <label className={`${styles.field} ${styles.fullField}`}><span>Nama brand / usaha / instansi (opsional)</span><input value={businessName} onChange={(event) => setBusinessName(event.target.value)} maxLength={160} placeholder="Nama brand, usaha, atau instansi" /></label>
            </div>
          </section>

          <section className={styles.formCard}>
            <div className={styles.sectionTitle}><span>03</span><div><h2>Brief desain</h2></div></div>
            <div className={styles.briefFields}>
              {fields.map((field) => (
                <label className={`${styles.field} ${field.type === "textarea" ? styles.fullField : ""}`} key={field.key}>
                  <span>{field.label} {field.required && <b>*</b>}</span>
                  {field.type === "select" ? (
                    <select value={brief[field.key] ?? ""} onChange={(event) => setBrief((old) => ({ ...old, [field.key]: event.target.value }))} required={field.required}>
                      <option value="">{field.placeholder}</option>
                      {(field.options ?? []).map((option) => <option value={option} key={option}>{option}</option>)}
                    </select>
                  ) : field.type === "textarea" ? (
                    <>
                    <textarea
                      value={brief[field.key] ?? ""}
                      onChange={(event) => setBrief((old) => ({ ...old, [field.key]: event.target.value }))}
                      onPaste={(event) => pasteFormattedText(event, brief[field.key] ?? "", (value) => setBrief((old) => ({ ...old, [field.key]: value })), 3000)}
                      required={field.required || (field.key === "visual_style_custom" && brief.visual_style === "Lainnya / tulis sendiri")}
                      rows={field.key === "content" ? 6 : 4}
                      maxLength={3000}
                      placeholder={field.placeholder}
                    />
                    
                    </>
                  ) : (
                    <input
                      type={field.type ?? "text"}
                      value={brief[field.key] ?? ""}
                      onChange={(event) => setBrief((old) => ({ ...old, [field.key]: event.target.value }))}
                      required={field.required}
                      min={field.min}
                      max={field.max}
                      maxLength={field.type === "number" ? undefined : 500}
                      placeholder={field.placeholder}
                    />
                  )}
                </label>
              ))}
              <label className={`${styles.field} ${styles.fullField}`}>
                <span>Tautan referensi (opsional)</span>
                <textarea rows={3} value={references} onChange={(event) => setReferences(event.target.value)} onPaste={(event) => pasteFormattedText(event, references, setReferences, 2000)} maxLength={2000} placeholder="Tempel tautan Google Drive, Pinterest, Behance, atau referensi lainnya." />
              </label>
              <div className={`${styles.field} ${styles.fullField}`}>
                <span>File referensi (opsional)</span>
                <label className={styles.uploadBox}>
                  <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple onChange={addReferenceFiles} />
                  <UploadCloud size={22} />
                  <strong>Pilih file</strong>
                  <small>JPG, PNG, WEBP, atau PDF · Maksimal 5 file · 10 MB per file</small>
                </label>
                {referenceFiles.length > 0 && (
                  <div className={styles.fileList}>
                    {referenceFiles.map((file, index) => (
                      <div className={styles.fileItem} key={`${file.name}-${file.lastModified}-${index}`}>
                        <FileImage size={17} />
                        <span><strong>{file.name}</strong><small>{formatFileSize(file.size)}</small></span>
                        <button type="button" onClick={() => setReferenceFiles((old) => old.filter((_, fileIndex) => fileIndex !== index))} aria-label={`Hapus ${file.name}`}><Trash2 size={15} /></button>
                      </div>
                    ))}
                  </div>
                )}
                <small className={styles.fieldHelp}>Total ukuran seluruh file maksimal 25 MB.</small>
              </div>
              <label className={`${styles.field} ${styles.fullField}`}><span>Catatan tambahan (opsional)</span><textarea rows={4} value={notes} onChange={(event) => setNotes(event.target.value)} onPaste={(event) => pasteFormattedText(event, notes, setNotes, 2000)} maxLength={2000} placeholder="Informasi lain yang perlu diketahui tim desain." /></label>
            </div>
          </section>

          <section className={styles.formCard}>
            <div className={styles.sectionTitle}><span>04</span><div><h2>Preferensi jadwal</h2></div></div>
            <div className={styles.twoColumns}>
              <label className={styles.field}><span>Target mulai pengerjaan (opsional)</span><input type="date" min={localToday()} value={preferredStartDate} onChange={(event) => { setPreferredStartDate(event.target.value); if (preferredCompletionDate && event.target.value && preferredCompletionDate < event.target.value) setPreferredCompletionDate(""); }} /></label>
              <label className={styles.field}><span>Target selesai yang diharapkan (opsional)</span><input type="date" min={preferredStartDate || localToday()} value={preferredCompletionDate} onChange={(event) => setPreferredCompletionDate(event.target.value)} /></label>
            </div>
            <AvailabilityCalendarModal />
          </section>

          <label className={styles.consent}>
            <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required />
            <span>Saya memastikan informasi dan materi referensi yang dikirim sudah benar serta dapat digunakan untuk proses penyusunan brief dan pengerjaan desain.</span>
          </label>
          {error && <div className={styles.error} role="alert">{error}</div>}
          <button className={styles.submitButton} type="submit" disabled={submitting || (pricingMode === "fixed" && !packageId) || !consent}>
            {submitting ? <><LoaderCircle size={17} className={styles.spin} /> Mengirim permintaan...</> : <>{isCustom ? "Kirim permintaan penawaran" : "Kirim permintaan desain"} <ArrowRight size={17} /></>}
          </button>
        </div>

        <aside className={styles.summary}>
          <div className={styles.summaryCard}>
            <span className={styles.kicker}>RINGKASAN PESANAN</span>
            <h3>{service.name}</h3>
            <div className={styles.summaryLine}><span>Jenis harga</span><strong>{pricingMode === "custom" ? "Penawaran khusus" : "Paket harga"}</strong></div>
            <div className={styles.summaryLine}><span>Paket</span><strong>{pricingMode === "custom" ? "Desain custom" : selectedPackage?.name ?? "Pilih paket"}</strong></div>
            <div className={styles.summaryLine}><span>Harga awal</span><strong>{pricingMode === "custom" ? "Menunggu penawaran" : selectedPackage ? formatIDR(selectedPackage.price) : "-"}</strong></div>
            <div className={styles.summaryLine}><span>Estimasi</span><strong>{pricingMode === "custom" ? "Dikonfirmasi admin" : selectedPackage ? `${selectedPackage.estimated_days} hari kerja` : "-"}</strong></div>
            <div className={styles.summaryLine}><span>Revisi gratis</span><strong>{pricingMode === "custom" ? "Sesuai penawaran" : selectedPackage ? `${selectedPackage.free_revision_count} kali` : "-"}</strong></div>
            <div className={styles.summaryLine}><span>Revisi tambahan</span><strong>{pricingMode === "custom" ? "Sesuai penawaran" : selectedPackage ? `${formatIDR(selectedPackage.additional_revision_fee)} / kali` : "-"}</strong></div>
          </div>
          <div className={styles.privacyCard}><ShieldCheck size={18} /><strong>Data dan referensi privat</strong><p>Informasi pemesan dan file referensi tidak ditampilkan kepada pengunjung lain.</p></div>
        </aside>
      </form>
    </div>
  );
}
