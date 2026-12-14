"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ClipboardList, Eye, LoaderCircle, MessageCircle, UserRound, X } from "lucide-react";
import { createProjectFromRequest, markRequestReviewed } from "./actions";
import { formatIDR } from "../../catalog-data";
import styles from "./request-manager.module.css";
import { pasteFormattedTextUncontrolled } from "@/lib/jasa-desain/text-format";

type ReferenceFile = { original_name: string; storage_path: string; mime_type: string; file_size: number; signed_url?: string | null };
type RequestRow = {
  id: string; request_no: string; service_name_snapshot: string; package_name_snapshot: string; pricing_mode: string;
  price_snapshot: number | null; output_summary_snapshot: string; estimated_days_snapshot: number; customer_name: string;
  customer_city: string; whatsapp_number: string; customer_email: string | null; business_name: string | null; brief: Record<string, unknown>;
  reference_links: string[]; reference_files: ReferenceFile[]; preferred_start_date: string | null; status: string; created_at: string;
  payment_status?: string | null; project_code?: string | null; project_status?: string | null; total_amount?: number | null; amount_paid?: number | null;
  invoice_id?: string | null; invoice_number?: string | null; initial_amount?: number | null; initial_invoice_type?: string | null; dp_due_date?: string | null;
  assigned_designer_name?: string | null; assigned_designer_email?: string | null;
};
type Designer = { id: string; display_name: string; email: string | null; specialties: string[]; is_active: boolean; invitation_status: string };

const projectStatusLabels: Record<string, string> = {
  waiting_dp_payment: "Menunggu pembayaran awal",
  scheduled: "Terjadwal",
  in_progress: "Dikerjakan",
  waiting_customer_review: "Menunggu pemeriksaan klien",
  revision: "Dalam revisi",
  waiting_final_payment: "Menunggu pelunasan",
  waiting_final_delivery: "Menunggu konfirmasi admin",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  on_hold: "Ditunda",
};

type RequestTab = "requests" | "active" | "completed";

export default function OrderRequestManager({ requests, designers, dpPercentage, pendingCount }: { requests: RequestRow[]; designers: Designer[]; dpPercentage: number; pendingCount: number }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<RequestTab>("requests");
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [message, setMessage] = useState<Record<string, string>>({});
  const [issued, setIssued] = useState<Record<string, Record<string, unknown>>>({});

  useEffect(() => {
    if (selectedId) return;
    const timer = window.setInterval(() => router.refresh(), 30000);
    return () => window.clearInterval(timer);
  }, [router, selectedId]);

  const requestItems = requests.filter((item) => item.status !== "converted");
  const activeItems = requests.filter((item) => item.status === "converted" && item.project_status !== "completed" && item.project_status !== "cancelled");
  const completedItems = requests.filter((item) => item.status === "converted" && item.project_status === "completed");
  const visibleItems = activeTab === "requests" ? requestItems : activeTab === "active" ? activeItems : completedItems;

  function createProject(event: React.FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    formData.set("requestId", id);
    startTransition(async () => {
      const result = await createProjectFromRequest(formData);
      setMessage((old) => ({ ...old, [id]: result.message }));
      if (result.success && result.data) setIssued((old) => ({ ...old, [id]: result.data! }));
    });
  }

  function review(id: string) {
    startTransition(async () => {
      const result = await markRequestReviewed(id);
      setMessage((old) => ({ ...old, [id]: result.message }));
    });
  }

  function sendPortalAccess(phone: string, customerName: string, projectCode: string, invoiceNumber: string) {
    const digits = phone.replace(/\D/g, "");
    const recipient = digits.startsWith("0") ? `62${digits.slice(1)}` : digits.startsWith("8") ? `62${digits}` : digits;
    if (!recipient || !projectCode) return;
    const portalUrl = `${window.location.origin}/jasa-desain/lacak`;
    const text = [
      `Assalamu'alaikum ${customerName},`,
      "Pesanan Jasa Desain kamu sudah disetujui oleh Kiki Kreator.",
      "",
      `Kode proyek: ${projectCode}`,
      `Invoice awal: ${invoiceNumber || "Tersedia di portal"}`,
      `Portal klien: ${portalUrl}`,
      "",
      "Masuk menggunakan kode proyek dan nomor WhatsApp yang sama saat memesan. Di portal, kamu dapat memilih pembayaran DP atau pembayaran penuh (jika tersedia), mengunduh invoice terbaru, memilih rekening/QRIS, dan mengirim bukti pembayaran.",
      "Pengerjaan dimulai setelah pembayaran diverifikasi admin.",
      "Terima kasih.",
    ].join("\n");
    window.open(`https://wa.me/${recipient}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }

  return <div className={styles.list}>
    <div className={styles.workflowTabs} role="tablist" aria-label="Status pesanan">
      <button type="button" role="tab" aria-selected={activeTab === "requests"} className={activeTab === "requests" ? styles.workflowTabActive : ""} onClick={() => setActiveTab("requests")}>Permintaan baru <span>{requestItems.length}</span></button>
      <button type="button" role="tab" aria-selected={activeTab === "active"} className={activeTab === "active" ? styles.workflowTabActive : ""} onClick={() => setActiveTab("active")}>Proyek berjalan <span>{activeItems.length}</span></button>
      <button type="button" role="tab" aria-selected={activeTab === "completed"} className={activeTab === "completed" ? styles.workflowTabActive : ""} onClick={() => setActiveTab("completed")}>Selesai <span>{completedItems.length}</span></button>
    </div>
    <div className={styles.listMeta}><span>{visibleItems.length} {activeTab === "requests" ? "permintaan" : "proyek"} pada daftar ini</span><span>{activeTab === "requests" ? `${pendingCount} perlu ditinjau` : "Status diperbarui otomatis"}</span></div>
    {!visibleItems.length ? <div className={styles.empty}><ClipboardList size={28} /><strong>{activeTab === "requests" ? "Belum ada permintaan baru" : activeTab === "active" ? "Belum ada proyek berjalan" : "Belum ada proyek selesai"}</strong><span>{activeTab === "requests" ? "Pesanan baru dari konsumen akan muncul di sini." : activeTab === "active" ? "Pesanan yang sudah dikonfirmasi akan tampil di sini selama masih dikerjakan." : "Proyek akan masuk ke tab ini setelah admin mengonfirmasi pengiriman file final melalui WhatsApp."}</span></div> : visibleItems.map((item) => {
      const result = issued[item.id];
      return <article className={styles.card} key={item.id}>
        <button type="button" className={styles.cardHead} onClick={() => setSelectedId(item.id)} aria-label={`Lihat detail pesanan ${item.customer_name}`} >
          <span className={styles.cardIcon}><ClipboardList size={18} /></span>
          <span className={styles.cardIdentity}><strong>{item.customer_name}</strong><small>{item.request_no} · {item.service_name_snapshot}</small></span>
          <span className={`${styles.status} ${item.payment_status ? item.payment_status.includes("ditolak") ? styles.paymentRejected : styles.paymentStatus : ""}`}>{item.payment_status ?? (item.status === "reviewed" ? "Ditinjau" : item.status === "accepted" ? "Diterima" : "Baru")}</span>
          {item.status === "converted" && <span className={`${styles.workStatus} ${item.project_status === "completed" ? styles.workStatusDone : ""}`}>{projectStatusLabels[item.project_status ?? ""] ?? "Proyek aktif"}</span>}
          <span className={styles.viewDetail}><Eye size={15}/> Detail</span>
        </button>
        {selectedId === item.id && <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setSelectedId(null); }}>
          <section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby={`order-detail-${item.id}`}>
            <header className={styles.modalHeader}>
              <div><span className={styles.modalKicker}>DETAIL PERMINTAAN</span><h2 id={`order-detail-${item.id}`}>{item.customer_name}</h2><p>{item.request_no} · {item.service_name_snapshot}</p></div>
              <button type="button" className={styles.modalClose} onClick={() => setSelectedId(null)} disabled={busy} aria-label="Tutup detail"><X size={18}/></button>
            </header>
            <div className={styles.body}>
          <div className={styles.summaryGrid}>
            <div><small>WhatsApp</small><strong>{item.whatsapp_number}</strong></div>
            <div><small>Domisili</small><strong>{item.customer_city || "Belum diisi"}</strong></div>
            <div><small>Paket</small><strong>{item.package_name_snapshot}</strong></div>
            <div><small>Harga awal</small><strong>{item.pricing_mode === "custom" ? "Custom quotation" : formatIDR(item.price_snapshot ?? 0)}</strong></div>
            <div><small>Preferensi mulai</small><strong>{item.preferred_start_date || "Fleksibel"}</strong></div>
          </div>
          {item.project_code && <div className={styles.projectPaymentSummary}>
            <div><small>Kode proyek</small><strong>{item.project_code}</strong></div>
            <div><small>Desainer ditugaskan</small><strong>{item.assigned_designer_name || "Belum ditetapkan"}</strong>{item.assigned_designer_email && <small>{item.assigned_designer_email}</small>}</div>
            <div><small>Total proyek</small><strong>{formatIDR(item.total_amount ?? 0)}</strong></div>
            <div><small>Sudah dibayar</small><strong>{formatIDR(item.amount_paid ?? 0)}</strong></div>
            <div><small>Status pekerjaan</small><strong>{projectStatusLabels[item.project_status ?? ""] ?? "Belum tersedia"}</strong></div>
          </div>}
          <div className={styles.brief}><strong>Brief konsumen</strong>{Object.entries(item.brief ?? {}).map(([key, value]) => <div className={styles.briefItem} key={key}><b>{key.replaceAll("_", " ")}</b><pre>{String(value ?? "-")}</pre></div>)}</div>
          {!!item.reference_links?.length && <div className={styles.references}><strong>Tautan referensi</strong>{item.reference_links.map((url) => <a href={url} target="_blank" rel="noreferrer" key={url}>{url}</a>)}</div>}
          {!!item.reference_files?.length && <div className={styles.references}><strong>File referensi yang diunggah</strong>{item.reference_files.map((file) => file.signed_url ? <a href={file.signed_url} target="_blank" rel="noreferrer" key={file.storage_path}>{file.original_name} · {(file.file_size / (1024 * 1024)).toFixed(1)} MB</a> : <span key={file.storage_path}>{file.original_name} · tautan file belum tersedia</span>)}</div>}
          {item.status === "converted" ? <div className={styles.issued}>
            <span className={styles.issuedIcon}><Check size={18}/></span>
            <div className={styles.issuedContent}>
              <div className={styles.issuedTitle}><strong>Permintaan sudah menjadi proyek</strong><span>{item.project_status === "completed" ? "Selesai" : "Proyek berjalan"}</span></div>
              <div className={styles.issuedDetails}>
                <div><small>Kode proyek</small><b>{item.project_code ?? "Sudah dibuat"}</b></div>
                <div><small>Invoice awal</small><b>{item.invoice_number ?? "Belum tersedia"}</b></div>
                <div><small>Skema pembayaran</small><b>{item.initial_invoice_type === "full" ? "Pembayaran penuh" : "DP awal"}</b></div>
                <div><small>Status pembayaran</small><b>{item.payment_status ?? "Belum tersedia"}</b></div>
                <div><small>Status pekerjaan</small><b>{projectStatusLabels[item.project_status ?? ""] ?? "Belum tersedia"}</b></div>
              </div>
              <div className={styles.invoiceActions}>
                {item.invoice_id && <a className={styles.downloadInvoice} href={`/jasa-desain/admin/invoice/${item.invoice_id}`}>Lihat invoice</a>}
                <button type="button" className={styles.downloadInvoice} onClick={() => sendPortalAccess(item.whatsapp_number, item.customer_name, item.project_code ?? "", item.invoice_number ?? "")}><MessageCircle size={13}/> Kirim akses portal</button>
              </div>
            </div>
          </div> : result ? <div className={styles.issued}>
            <span className={styles.issuedIcon}><Check size={18}/></span>
            <div className={styles.issuedContent}>
              <div className={styles.issuedTitle}><strong>Invoice awal berhasil diterbitkan</strong><span>Proyek berjalan</span></div>
              <div className={styles.issuedDetails}>
                <div><small>Kode proyek</small><b>{String(result.project_code)}</b></div>
                <div><small>Invoice awal</small><b>{String(result.invoice_number)}</b></div>
                <div><small>Skema pembayaran</small><b>DP {String(result.dp_percentage)}%</b></div>
                <div><small>Nominal invoice</small><b>{formatIDR(Number(result.dp_amount))}</b></div>
              </div>
              <div className={styles.invoiceActions}>
                {result.invoice_id && <a className={styles.downloadInvoice} href={`/jasa-desain/admin/invoice/${String(result.invoice_id)}`}>Lihat invoice</a>}
                <button type="button" className={styles.downloadInvoice} onClick={() => sendPortalAccess(item.whatsapp_number, item.customer_name, String(result.project_code), String(result.invoice_number))}><MessageCircle size={13}/> Kirim akses portal</button>
              </div>
            </div>
          </div> : <form className={styles.assignForm} onSubmit={(event) => createProject(event, item.id)}>
            <input type="hidden" name="pricingMode" value={item.pricing_mode} />
            <div className={styles.formTitle}><UserRound size={16} /><strong>Konfirmasi proyek dan terbitkan invoice awal</strong></div>
            <div className={styles.formGrid}>
              <label><span>Desainer</span><select name="designerId" defaultValue="" required><option value="">Pilih desainer</option>{designers.map((designer) => <option value={designer.id} key={designer.id}>{designer.display_name}{designer.email ? ` · ${designer.email}` : ""}{designer.specialties?.length ? ` · ${designer.specialties.join(", ")}` : ""}</option>)}</select></label>
              <label><span>Tanggal mulai</span><input type="date" name="startDate" min={new Date().toISOString().slice(0,10)} required defaultValue={item.preferred_start_date ?? ""} /></label>
              <label><span>Target selesai</span><input type="date" name="dueDate" min={item.preferred_start_date ?? new Date().toISOString().slice(0,10)} required /></label>
              {item.pricing_mode === "custom" && <>
                <label><span>Harga penawaran (Rp)</span><input type="number" name="totalAmount" min="1" step="1" required placeholder="Masukkan harga yang disepakati" /></label>
                <label><span>Ringkasan output</span><input name="outputSummary" required placeholder="Contoh: 8 desain feed + 4 story" /></label>
                <label><span>Estimasi (hari kerja)</span><input type="number" name="estimatedDays" min="1" max="365" required placeholder="Contoh: 7" /></label>
                <label><span>Revisi gratis</span><input type="number" name="freeRevisionCount" min="0" max="50" required placeholder="Contoh: 2" /></label>
                <label><span>Biaya revisi tambahan (Rp)</span><input type="number" name="additionalRevisionFee" min="0" step="1" required placeholder="Contoh: 25000" /></label>
              </>}
              <label className={styles.full}><span>Catatan admin</span><textarea name="adminNote" rows={3} maxLength={2000} onPaste={(event) => pasteFormattedTextUncontrolled(event, 2000)} placeholder="Catatan internal atau ketentuan proyek (opsional)" /></label>
            </div>
            <div className={styles.formFooter}><span>Invoice awal menggunakan DP {dpPercentage}%. Klien dapat memilih pembayaran penuh melalui portal jika diizinkan pengaturan.</span><button disabled={busy} type="submit">{busy ? <LoaderCircle size={15} /> : <Check size={15} />} Terbitkan invoice & aktifkan portal</button></div>
            {message[item.id] && <p className={styles.feedback}>{message[item.id]}</p>}
          </form>}
          {!result && item.status === "submitted" && <button type="button" className={styles.reviewButton} disabled={busy} onClick={() => review(item.id)}>Tandai sudah ditinjau</button>}
            </div>
          </section>
        </div>}
      </article>;
    })}
  </div>;
}
