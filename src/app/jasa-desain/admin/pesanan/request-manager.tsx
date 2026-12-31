"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, ClipboardList, Eye, LoaderCircle, MessageCircle, UserRound, X } from "lucide-react";
import { createProjectFromRequest, markRequestReviewed } from "./actions";
import { formatIDR } from "../../catalog-data";
import styles from "./request-manager.module.css";
import projectStyles from "../proyek/project-admin-manager.module.css";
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
type BadgeTone = "green" | "amber" | "blue" | "purple" | "red" | "neutral";

function requestStatus(status: string): { label: string; tone: BadgeTone } {
  if (status === "submitted") return { label: "Baru", tone: "amber" };
  if (status === "reviewed") return { label: "Ditinjau", tone: "blue" };
  if (status === "accepted") return { label: "Diterima", tone: "green" };
  if (status === "rejected" || status === "cancelled") {
    return { label: status === "rejected" ? "Ditolak" : "Dibatalkan", tone: "red" };
  }
  return { label: status.replaceAll("_", " "), tone: "neutral" };
}

function projectTone(status: string | null | undefined): BadgeTone {
  if (status === "completed") return "green";
  if (status === "scheduled" || status === "in_progress") return "blue";
  if (status === "revision") return "purple";
  if (status?.startsWith("waiting_")) return "amber";
  if (status === "cancelled") return "red";
  return "neutral";
}

function paymentTone(status: string | null | undefined): BadgeTone {
  const value = (status ?? "").toLowerCase();
  if (value.includes("ditolak") || value.includes("dibatalkan")) return "red";
  if (value === "lunas" || value.includes("terverifikasi")) return "green";
  if (value.includes("menunggu")) return "amber";
  return "neutral";
}

function dateLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }).format(date);
}

function OrderBadge({ label, tone }: { label: string; tone: BadgeTone }) {
  const toneClass = tone === "green" ? projectStyles.statusSuccess
    : tone === "amber" || tone === "purple" ? projectStyles.statusAttention
    : tone === "red" ? styles.statusDanger
    : projectStyles.statusNeutral;
  return <span className={`${projectStyles.status} ${toneClass}`}>{label}</span>;
}

export default function OrderRequestManager({ requests, designers, dpPercentage, pendingCount }: { requests: RequestRow[]; designers: Designer[]; dpPercentage: number; pendingCount: number }) {
  const [selectedRequest, setSelectedRequest] = useState<RequestRow | null>(null);
  const [clientInfoOpen, setClientInfoOpen] = useState(false);
  const selectedId = selectedRequest?.id ?? null;

  useEffect(() => {
    setClientInfoOpen(false);
  }, [selectedId]);
  const [activeTab, setActiveTab] = useState<RequestTab>("requests");
  const router = useRouter();
  const modalBodyRef = useRef<HTMLDivElement>(null);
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

  // The dialog lives outside the table, so horizontal scrolling never clips
  // it. Keep the confirmation accessible even if the newly created project
  // moves outside the current month filter and leaves the refreshed list.
  const result = selectedId ? issued[selectedId] : undefined;
  const item = requests.find((request) => request.id === selectedId)
    ?? ((busy || result) ? selectedRequest : null);

  // After confirming an order at the end of the brief, bring the new
  // project summary and invoice/portal actions straight into view.
  useEffect(() => {
    if (result || item?.status === "converted") {
      modalBodyRef.current?.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [result, item?.status, selectedId]);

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
    <div className={`${projectStyles.tabs} ${styles.requestTabs}`} role="tablist" aria-label="Status pesanan">
      <button type="button" role="tab" aria-selected={activeTab === "requests"} className={activeTab === "requests" ? projectStyles.tabActive : ""} onClick={() => setActiveTab("requests")}>Permintaan baru <span>{requestItems.length}</span></button>
      <button type="button" role="tab" aria-selected={activeTab === "active"} className={activeTab === "active" ? projectStyles.tabActive : ""} onClick={() => setActiveTab("active")}>Proyek berjalan <span>{activeItems.length}</span></button>
      <button type="button" role="tab" aria-selected={activeTab === "completed"} className={activeTab === "completed" ? projectStyles.tabActive : ""} onClick={() => setActiveTab("completed")}>Selesai <span>{completedItems.length}</span></button>
    </div>
    <div className={styles.listMeta}><span>{visibleItems.length} {activeTab === "requests" ? "permintaan" : "proyek"} pada daftar ini</span><span>{activeTab === "requests" ? `${pendingCount} perlu ditinjau` : "Status diperbarui otomatis"}</span></div>
    {!visibleItems.length ? (
      <div className={projectStyles.empty} role="status">
        <ClipboardList size={28} aria-hidden="true"/>
        <strong>{activeTab === "requests" ? "Belum ada permintaan baru" : activeTab === "active" ? "Belum ada proyek berjalan" : "Belum ada proyek selesai"}</strong>
        <span>{activeTab === "requests" ? "Pesanan baru dari konsumen akan muncul di sini." : activeTab === "active" ? "Pesanan yang sudah dikonfirmasi akan tampil di sini selama masih dikerjakan." : "Proyek akan masuk ke tab ini setelah admin mengonfirmasi pengiriman file final melalui WhatsApp."}</span>
      </div>
    ) : (
      <div className={`${projectStyles.tableWrap} ${styles.tableScroll}`} role="region" aria-label="Daftar permintaan pesanan" tabIndex={0}>
        <table className={projectStyles.table} aria-label={activeTab === "requests" ? "Permintaan baru" : activeTab === "active" ? "Proyek berjalan" : "Proyek selesai"}>
          <colgroup>
            <col style={{ width: "23%" }}/>
            <col style={{ width: "23%" }}/>
            <col style={{ width: "20%" }}/>
            <col style={{ width: "21%" }}/>
            <col style={{ width: "13%" }}/>
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Klien / pesanan</th>
              <th scope="col">Jenis desain</th>
              <th scope="col">{activeTab === "requests" ? "Tanggal masuk" : "Pembayaran"}</th>
              <th scope="col">{activeTab === "requests" ? "Status permintaan" : "Status proyek"}</th>
              <th scope="col" aria-label="Aksi"/>
            </tr>
          </thead>
          <tbody>
            {visibleItems.map((row) => {
              const requestState = requestStatus(row.status);
              return (
                <tr key={row.id} onClick={() => setSelectedRequest(row)}>
                  <td>
                    <button type="button" className={projectStyles.projectButton}
                      aria-label={`Lihat detail pesanan ${row.customer_name}`} onClick={() => setSelectedRequest(row)}>
                      <strong>{row.customer_name}</strong>
                      <small>{row.request_no}</small>
                    </button>
                  </td>
                  <td>
                    <span className={projectStyles.serviceCell}>{row.service_name_snapshot}</span>
                    {row.package_name_snapshot && <small className={projectStyles.packageCell}>{row.package_name_snapshot}</small>}
                  </td>
                  <td>{activeTab === "requests"
                    ? <span className={projectStyles.designerCell}><time dateTime={row.created_at}>{dateLabel(row.created_at)}</time></span>
                    : <OrderBadge label={row.payment_status ?? "Belum tersedia"} tone={paymentTone(row.payment_status)}/>}
                  </td>
                  <td>{activeTab === "requests"
                    ? <OrderBadge label={requestState.label} tone={requestState.tone}/>
                    : <OrderBadge label={projectStatusLabels[row.project_status ?? ""] ?? "Proyek aktif"} tone={projectTone(row.project_status)}/>}
                  </td>
                  <td>
                    <button type="button" className={projectStyles.detailButton}
                      onClick={(event) => { event.stopPropagation(); setSelectedRequest(row); }} aria-label={`Lihat detail ${row.customer_name}`}>
                      <Eye size={14} aria-hidden="true"/> Detail
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    )}
    {item && <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setSelectedRequest(null); }}>
          <section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby={`order-detail-${item.id}`}>
            <header className={styles.modalHeader}>
              <div><span className={styles.modalKicker}>DETAIL PERMINTAAN</span><h2 id={`order-detail-${item.id}`}>{item.customer_name}</h2><p>{item.request_no} · {item.service_name_snapshot}</p></div>
              <button type="button" className={styles.modalClose} onClick={() => setSelectedRequest(null)} disabled={busy} aria-label="Tutup detail"><X size={18}/></button>
            </header>
            <div className={styles.body} ref={modalBodyRef}>
          {item.status === "converted" ? <div className={styles.issued}>
            <span className={styles.issuedIcon}><Check size={18}/></span>
            <div className={styles.issuedContent}>
              <div className={styles.issuedTitle}><strong>Permintaan sudah menjadi proyek</strong><OrderBadge label={projectStatusLabels[item.project_status ?? ""] ?? "Belum tersedia"} tone={projectTone(item.project_status)}/></div>
              <div className={styles.issuedDetails}>
                <div><small>Kode proyek</small><b>{item.project_code ?? "Sudah dibuat"}</b></div>
                <div><small>Invoice awal</small><b>{item.invoice_number ?? "Belum tersedia"}</b></div>
                <div><small>Skema pembayaran</small><b>{item.initial_invoice_type === "full" ? "Pembayaran penuh" : "DP awal"}</b></div>
                <div><small>Status pembayaran</small><b>{item.payment_status ?? "Belum tersedia"}</b></div>
                <div><small>Desainer ditugaskan</small><b>{item.assigned_designer_name || "Belum ditetapkan"}</b>{item.assigned_designer_email && <small>{item.assigned_designer_email}</small>}</div>
                <div><small>Total proyek</small><b>{item.total_amount == null ? "Belum tersedia" : formatIDR(item.total_amount)}</b></div>
                <div><small>Sudah dibayar</small><b>{item.amount_paid == null ? "Belum tersedia" : formatIDR(item.amount_paid)}</b></div>
              </div>
              <div className={styles.invoiceActions}>
                {item.invoice_id && <a className={styles.downloadInvoice} href={`/jasa-desain/admin/invoice/${item.invoice_id}`}>Lihat invoice</a>}
                <button type="button" className={styles.downloadInvoice} onClick={() => sendPortalAccess(item.whatsapp_number, item.customer_name, item.project_code ?? "", item.invoice_number ?? "")}><MessageCircle size={13}/> Kirim akses portal</button>
              </div>
            </div>
          </div> : result ? <div className={styles.issued}>
            <span className={styles.issuedIcon}><Check size={18}/></span>
            <div className={styles.issuedContent}>
              <div className={styles.issuedTitle}><strong>Invoice awal berhasil diterbitkan</strong><OrderBadge label="Proyek berjalan" tone="green"/></div>
              <div className={styles.issuedDetails}>
                <div><small>Kode proyek</small><b>{String(result.project_code)}</b></div>
                <div><small>Invoice awal</small><b>{String(result.invoice_number)}</b></div>
                <div><small>Skema pembayaran</small><b>DP {String(result.dp_percentage)}%</b></div>
                <div><small>Nominal invoice</small><b>{formatIDR(Number(result.dp_amount))}</b></div>
              </div>
              <div className={styles.invoiceActions}>
                {typeof result.invoice_id === "string" && <a className={styles.downloadInvoice} href={`/jasa-desain/admin/invoice/${result.invoice_id}`}>Lihat invoice</a>}
                <button type="button" className={styles.downloadInvoice} onClick={() => sendPortalAccess(item.whatsapp_number, item.customer_name, String(result.project_code), String(result.invoice_number))}><MessageCircle size={13}/> Kirim akses portal</button>
              </div>
            </div>
          </div> : null}
          <div className={styles.clientAccordion}>
            <button
              type="button"
              className={styles.clientAccordionToggle}
              aria-expanded={clientInfoOpen}
              onClick={() => setClientInfoOpen((open) => !open)}
            >
              <span className={styles.clientAccordionLeft}>
                <span className={styles.clientAccordionIcon}><UserRound size={16} /></span>
                <span className={styles.clientAccordionTitle}>
                  <strong>{item.customer_name}</strong>
                  <small>{clientInfoOpen ? "Klik untuk menyembunyikan data klien" : "Data klien · klik untuk melihat detail"}</small>
                </span>
              </span>
              <ChevronDown size={17} className={clientInfoOpen ? styles.clientChevronOpen : styles.clientChevron} />
            </button>

            {clientInfoOpen && (
              <div className={styles.clientDetailList}>
                <div className={styles.clientDetailRow}>
                  <span>Nama klien</span>
                  <strong>{item.customer_name}</strong>
                </div>
                <div className={styles.clientDetailRow}>
                  <span>WhatsApp</span>
                  <strong>{item.whatsapp_number}</strong>
                </div>
                <div className={styles.clientDetailRow}>
                  <span>Domisili</span>
                  <strong>{item.customer_city || "Belum diisi"}</strong>
                </div>
                {item.customer_email && (
                  <div className={styles.clientDetailRow}>
                    <span>Email</span>
                    <strong>{item.customer_email}</strong>
                  </div>
                )}
                {item.business_name && (
                  <div className={styles.clientDetailRow}>
                    <span>Brand / Usaha</span>
                    <strong>{item.business_name}</strong>
                  </div>
                )}
                <div className={styles.clientDetailRow}>
                  <span>Layanan</span>
                  <strong>{item.service_name_snapshot}</strong>
                </div>
                <div className={styles.clientDetailRow}>
                  <span>Paket</span>
                  <strong>{item.package_name_snapshot}</strong>
                </div>
                <div className={styles.clientDetailRow}>
                  <span>Harga awal</span>
                  <strong>{item.pricing_mode === "custom" ? "Custom quotation" : formatIDR(item.price_snapshot ?? 0)}</strong>
                </div>
                <div className={styles.clientDetailRow}>
                  <span>Preferensi mulai</span>
                  <strong>{item.preferred_start_date || "Fleksibel"}</strong>
                </div>
              </div>
            )}
          </div>
          <div className={styles.brief}><strong>Brief konsumen</strong>{Object.entries(item.brief ?? {}).map(([key, value]) => <div className={styles.briefItem} key={key}><b>{key.replaceAll("_", " ")}</b><pre>{String(value ?? "-")}</pre></div>)}</div>
          {!!item.reference_links?.length && <div className={styles.references}><strong>Tautan referensi</strong>{item.reference_links.map((url) => <a href={url} target="_blank" rel="noreferrer" key={url}>{url}</a>)}</div>}
          {!!item.reference_files?.length && <div className={styles.references}><strong>File referensi yang diunggah</strong>{item.reference_files.map((file) => file.signed_url ? <a href={file.signed_url} target="_blank" rel="noreferrer" key={file.storage_path}>{file.original_name} · {(file.file_size / (1024 * 1024)).toFixed(1)} MB</a> : <span key={file.storage_path}>{file.original_name} · tautan file belum tersedia</span>)}</div>}
          {item.status !== "converted" && !result && <form className={styles.assignForm} onSubmit={(event) => createProject(event, item.id)}>
            <input type="hidden" name="pricingMode" value={item.pricing_mode} />
            <div className={styles.formTitle}><UserRound size={16} /><strong>Konfirmasi proyek dan terbitkan invoice awal</strong></div>
            <div className={styles.formGrid}>
              <label><span>Desainer</span><select name="designerId" defaultValue="" required><option value="">Pilih desainer</option>{designers.map((designer) => <option value={designer.id} key={designer.id}>{designer.display_name}</option>)}</select></label>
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
  </div>;
}
