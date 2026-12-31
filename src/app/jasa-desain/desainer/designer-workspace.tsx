"use client";

import { safeReferenceLinks } from "@/lib/jasa-desain/revision-billing";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  LoaderCircle,
  LockKeyhole,
  MessageSquareText,
  SlidersHorizontal,
  UploadCloud,
  UserRound,
  X,
} from "lucide-react";
import { updateDesignerProjectProgress } from "./actions";
import { downloadDesignerBriefPdf } from "./designer-brief-pdf";
import type { DesignerProject } from "./designer-data";
import styles from "./designer-workspace.module.css";
import DesignerFileUpload from "./designer-file-upload";

type View = "all" | "revision" | "delivery";
type TaskTab = "tasks" | "completed";

const statuses = [
  { value: "scheduled", label: "Terjadwal" },
  { value: "in_progress", label: "Dalam pengerjaan" },
  { value: "revision", label: "Dalam revisi" },
  { value: "on_hold", label: "Ditunda" },
];

const statusLabels: Record<string, string> = {
  waiting_dp_payment: "Menunggu pembayaran awal",
  scheduled: "Terjadwal",
  in_progress: "Dalam pengerjaan",
  waiting_customer_review: "Menunggu pemeriksaan klien",
  revision: "Dalam revisi",
  waiting_final_payment: "Menunggu pelunasan klien",
  waiting_final_delivery: "Menunggu konfirmasi admin",
  completed: "Selesai",
  on_hold: "Ditunda",
};

function formatDate(value: string | null) {
  if (!value) return "Belum diatur";
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${value.slice(0, 10)}T00:00:00`));
}

function monthOf(value: string | null | undefined) {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.slice(0, 7);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 7);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" }).format(date);
}

function projectOverlapsMonth(project: DesignerProject, selectedMonth: string) {
  if (selectedMonth === "all") return true;
  const start = monthOf(project.start_date || project.created_at);
  const end = monthOf(project.target_completion_date || project.start_date || project.created_at);
  return Boolean(start && end && start <= selectedMonth && end >= selectedMonth);
}

function projectCompletedInMonth(project: DesignerProject, selectedMonth: string) {
  if (selectedMonth === "all") return true;
  return monthOf(project.completed_at || project.updated_at || project.target_completion_date || project.created_at) === selectedMonth;
}

function displayProgress(project: DesignerProject) {
  return ["waiting_final_payment", "waiting_final_delivery", "completed"].includes(project.status) ? 100 : project.progress_percent;
}

const privateBriefKey = /(?:^|_)(?:phone|whatsapp|mobile|email|contact|address|domisili|customer_city|customer_name|client_name|project_code|invoice|kode_proyek)(?:$|_)/i;
const briefLabels: Record<string, string> = {
  platform: "Platform", content_type: "Jenis konten", content_theme: "Tema konten", content: "Materi desain",
  visual_style: "Gaya visual", visual_style_custom: "Keterangan gaya visual", brand_colors: "Warna brand",
  additional_notes: "Catatan tambahan", preferred_completion_date: "Target selesai yang diminta", reference_links: "Tautan referensi",
  event_name: "Nama acara", event_type: "Jenis acara", event_date: "Tanggal acara", event_location: "Lokasi acara",
  brand_name: "Nama brand", industry: "Bidang usaha", brand_personality: "Karakter brand", products: "Produk yang ditampilkan",
  product_name: "Nama produk", packaging_type: "Jenis kemasan", product_details: "Detail produk", mandatory_info: "Informasi wajib",
  format: "Format desain", size: "Ukuran desain", media_type: "Jenis media", hosts: "Nama penyelenggara",
};

function briefLabel(key: string) {
  return briefLabels[key] ?? key.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function sanitizeBriefValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeBriefValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([key]) => !privateBriefKey.test(key)).map(([key, item]) => [key, sanitizeBriefValue(item)]));
  }
  return value;
}

function formatBriefValue(value: unknown) {
  const safeValue = sanitizeBriefValue(value);
  if (safeValue === null || safeValue === undefined || safeValue === "") return "-";
  if (Array.isArray(safeValue)) return safeValue.map((item) => typeof item === "object" ? JSON.stringify(item) : String(item)).join(", ");
  if (typeof safeValue === "object") return JSON.stringify(safeValue, null, 2);
  return String(safeValue);
}

function briefEntries(project: DesignerProject) {
  return Object.entries(project.brief ?? {}).filter(([key, value]) => {
    if (privateBriefKey.test(key)) return false;
    if (value === null || value === undefined) return false;
    if (typeof value === "string") return value.trim().length > 0;
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === "object") return Object.keys(value as Record<string, unknown>).length > 0;
    return true;
  });
}

function ModalPortal({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setMounted(true);
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  if (!mounted) return null;
  return createPortal(children, document.body);
}

function BriefDialog({ project, onClose, view, readOnly }: { project: DesignerProject; onClose: () => void; view: View; readOnly: boolean }) {
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfMessage, setPdfMessage] = useState("");
  const entries = briefEntries(project);
  const waitingDp = project.status === "waiting_dp_payment";
  const waitingFinalPayment = project.status === "waiting_final_payment";
  const waitingFinal = project.status === "waiting_final_delivery";
  const waitingReview = project.status === "waiting_customer_review";
  const revisionAwaitingClientApproval = project.revisionAwaitingClientApproval;
  const revisionPaymentPending = project.revisionPaymentPending;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function downloadPdf() {
    if (pdfBusy) return;
    setPdfBusy(true);
    setPdfMessage("");
    try {
      await downloadDesignerBriefPdf(project);
      setPdfMessage("PDF brief berhasil dibuat.");
    } catch (error) {
      setPdfMessage(error instanceof Error ? error.message : "PDF brief belum dapat dibuat.");
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <ModalPortal>
      <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={styles.briefModal} role="dialog" aria-modal="true" aria-labelledby="designer-brief-title" onMouseDown={(event) => event.stopPropagation()}>
        <header className={styles.modalHeader}>
          <div>
            <span className={styles.kicker}>DETAIL PROYEK</span>
            <h2 id="designer-brief-title">{project.customer_name}</h2>
            <p>{project.service_name_snapshot} · {project.package_name_snapshot}</p>
          </div>
          <button type="button" onClick={onClose} className={styles.modalClose} aria-label="Tutup detail proyek"><X size={19}/></button>
        </header>

        {view === "all" && <div className={styles.modalActions}>
          <button type="button" onClick={downloadPdf} disabled={pdfBusy} className={styles.pdfButton}>
            {pdfBusy ? <LoaderCircle size={15} className={styles.spin}/> : <Download size={15}/>} {pdfBusy ? "Membuat PDF..." : "Unduh brief PDF"}
          </button>
          {pdfMessage && <span role="status">{pdfMessage}</span>}
        </div>}

        <div className={styles.modalBody}>
          {view === "revision" ? (
            <section className={styles.briefSection}>
              <h3><MessageSquareText size={15}/> Keterangan revisi dari klien</h3>
              {project.revisions.length ? <div className={styles.revisionDetailList}>{project.revisions.slice().reverse().map((revision) => (
                <article className={styles.revisionDetailItem} key={revision.id}>
                  <div className={styles.revisionDetailTop}>
                    <strong>Revisi #{revision.revision_number}</strong>
                    <span>{revision.status === "submitted" ? "Baru diajukan" : revision.status === "reviewed" ? "Ditinjau" : revision.status === "in_progress" ? "Sedang dikerjakan" : revision.status === "completed" ? "Selesai" : revision.status === "rejected" ? "Dibatalkan/ditolak" : revision.status.replaceAll("_", " ")}</span>
                  </div>
                  <p>{revision.description}</p>
                  {safeReferenceLinks(revision.attachment_paths).map((url, i) => <p key={url + i}><a href={url} target="_blank" rel="noopener noreferrer" className="underline">Buka referensi {i + 1}</a></p>)}
                  {Number(revision.additional_fee) > 0 && revision.status !== "rejected" && <small>{revision.payment_status === "paid" ? "Pembayaran revisi terverifikasi" : revision.status === "awaiting_payment_approval" ? "Menunggu persetujuan biaya" : revision.payment_status === "proof_submitted" ? "Bukti pembayaran menunggu verifikasi" : "Pembayaran revisi belum terverifikasi"}</small>}
                  <small>Diajukan {new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(revision.requested_at))}</small>
                  {revision.additional_fee > 0 && <b>Biaya tambahan: Rp {Number(revision.additional_fee).toLocaleString("id-ID")}</b>}
                </article>
              ))}</div> : <p className={styles.noBrief}>Belum ada keterangan revisi yang tersimpan untuk proyek ini.</p>}
            </section>
          ) : view === "delivery" ? (
            <section className={styles.briefSection}>
              <h3><UploadCloud size={16}/> Pengiriman desain</h3>
              {waitingFinal ? (
                <div className={styles.deliveryGuidance}>
                  <span className={styles.deliveryGuidanceIcon}><LockKeyhole size={17}/></span>
                  <div>
                    <strong>Menunggu konfirmasi admin</strong>
                    <p>Pembayaran sudah lunas. Admin akan mengirim file final melalui WhatsApp dan mengonfirmasi penyelesaian proyek.</p>
                  </div>
                </div>
              ) : ["in_progress", "revision"].includes(project.status) && !revisionAwaitingClientApproval && !revisionPaymentPending ? (
                readOnly ? <p className={styles.noBrief}>Pengiriman tersedia pada akun desainer asli. Mode pengujian hanya lihat.</p> : <DesignerFileUpload projectId={project.id} />
              ) : (
                <div className={styles.deliveryGuidance}>
                  <span className={styles.deliveryGuidanceIcon}><LockKeyhole size={17}/></span>
                  <div>
                    <strong>{waitingDp ? "Menunggu pembayaran awal" : waitingReview ? "Preview sudah dikirim" : waitingFinalPayment ? "Menunggu pelunasan" : revisionAwaitingClientApproval ? "Menunggu persetujuan biaya revisi" : revisionPaymentPending ? "Menunggu pembayaran revisi" : project.status === "scheduled" ? "Proyek sudah dijadwalkan" : project.status === "on_hold" ? "Proyek sedang ditunda" : project.status === "completed" ? "Proyek selesai" : "Unggah belum tersedia"}</strong>
                    <p>
                      {waitingDp && "Unggah preview akan terbuka setelah pembayaran awal (DP atau penuh) diverifikasi admin."}
                      {waitingReview && "Preview sudah tersedia di portal klien. Tunggu klien menyetujui desain atau mengajukan revisi."}
                      {waitingFinalPayment && "Preview telah disetujui. Menunggu pelunasan konsumen diverifikasi admin."}
                      {revisionAwaitingClientApproval && "Revisi tambahan menunggu persetujuan biaya dari klien. Pengerjaan belum dibuka."}
                      {revisionPaymentPending && "Biaya revisi tambahan belum lunas terverifikasi. Unggah preview revisi belum dibuka."}
                      {project.status === "scheduled" && "Ubah status pekerjaan menjadi Dalam pengerjaan melalui menu Tugas Saya untuk membuka unggah preview."}
                      {project.status === "on_hold" && "Proyek sedang ditunda. Hubungi admin untuk memastikan kapan pengerjaan dapat dilanjutkan."}
                      {project.status === "completed" && "Admin telah mengonfirmasi file final dikirim melalui WhatsApp. Proyek selesai."}
                    </p>
                  </div>
                </div>
              )}
              <p className={styles.uploadVisibilityNote}>Preview ditampilkan di portal klien. File final dikirim oleh admin melalui WhatsApp.</p>
            </section>
          ) : (
            <>
              <section className={styles.briefSection}>
                <h3><UserRound size={15}/> Klien</h3>
                <div className={styles.clientGrid}>
                  <div><small>Nama klien</small><strong>{project.customer_name}</strong></div>
                </div>
              </section>

              <section className={styles.briefSection}>
                <h3><FileText size={15}/> Informasi proyek</h3>
                <div className={styles.clientGrid}>
                  <div><small>Jenis desain</small><strong>{project.service_name_snapshot}</strong></div>
                  <div><small>Paket</small><strong>{project.package_name_snapshot}</strong></div>
                  <div><small>Output</small><strong>{project.output_summary_snapshot || "Belum ditentukan"}</strong></div>
                  <div><small>Tanggal mulai</small><strong>{formatDate(project.start_date)}</strong></div>
                  <div><small>Target selesai</small><strong>{formatDate(project.target_completion_date)}</strong></div>
                  <div><small>Status pekerjaan</small><strong>{statusLabels[project.status] ?? project.status.replaceAll("_", " ")}</strong></div>
                  <div><small>Progres</small><strong>{displayProgress(project)}%</strong></div>
                </div>
              </section>

              {(waitingDp || waitingReview || waitingFinalPayment || revisionAwaitingClientApproval || revisionPaymentPending) && (
                <section className={styles.briefSection}>
                  <h3><LockKeyhole size={15}/> Status akses pekerjaan</h3>
                  <div className={styles.lockedNotice}>
                    {waitingDp && "Pengerjaan dan unggah preview dibuka setelah pembayaran awal (DP atau penuh) diverifikasi admin."}
                    {waitingReview && "Preview sudah dikirim. Tunggu klien menyetujui desain atau mengajukan revisi."}
                    {revisionAwaitingClientApproval && "Pengajuan revisi tambahan menunggu persetujuan biaya dari klien. Pengerjaan belum dibuka."}
                    {revisionPaymentPending && "Biaya revisi tambahan menunggu pembayaran terverifikasi. Pengerjaan revisi belum dibuka."}
                    {waitingFinalPayment && "Preview telah disetujui. Menunggu pelunasan konsumen diverifikasi sebelum admin mengirim file final."}
                  </div>
                </section>
              )}

              <section className={styles.briefSection}>
                <h3><MessageSquareText size={15}/> Kebutuhan desain dari klien</h3>
                {entries.length ? <div className={styles.briefFields}>{entries.map(([key, value]) => (
                  <article key={key}>
                    <strong>{briefLabel(key)}</strong>
                    <p>{formatBriefValue(value)}</p>
                  </article>
                ))}</div> : <p className={styles.noBrief}>Belum ada rincian brief yang tersimpan pada proyek ini.</p>}
              </section>

              {project.revisions.length > 0 && <section className={styles.briefSection}>
                <h3><MessageSquareText size={15}/> Catatan revisi</h3>
                <div className={styles.briefFields}>{project.revisions.map((revision) => (
                  <article key={revision.id}>
                    <strong>Revisi #{revision.revision_number} · {revision.status.replaceAll("_", " ")}</strong>
                    <p>{revision.description}</p>
                  {safeReferenceLinks(revision.attachment_paths).map((url, i) => <p key={url + i}><a href={url} target="_blank" rel="noopener noreferrer" className="underline">Buka referensi {i + 1}</a></p>)}
                  {Number(revision.additional_fee) > 0 && revision.status !== "rejected" && <small>{revision.payment_status === "paid" ? "Pembayaran revisi terverifikasi" : revision.status === "awaiting_payment_approval" ? "Menunggu persetujuan biaya" : revision.payment_status === "proof_submitted" ? "Bukti pembayaran menunggu verifikasi" : "Pembayaran revisi belum terverifikasi"}</small>}
                    {revision.additional_fee > 0 && <small>Biaya tambahan: Rp {Number(revision.additional_fee).toLocaleString("id-ID")}</small>}
                  </article>
                ))}</div>
              </section>}
            </>
          )}
        </div>
        <footer className={styles.modalFooter}><span>Detail ini hanya dapat diakses oleh desainer yang ditugaskan pada proyek.</span><button type="button" onClick={onClose}>Tutup detail</button></footer>
      </section>
      </div>
    </ModalPortal>
  );
}

function ProgressDialog({ project, onClose }: { project: DesignerProject; onClose: () => void }) {
  const router = useRouter();
  const [progress, setProgress] = useState(project.progress_percent);
  const [status, setStatus] = useState(project.status);
  const [lastSaved, setLastSaved] = useState({ progress: project.progress_percent, status: project.status });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  async function saveChanges() {
    if (busy) return;
    if (progress === lastSaved.progress && status === lastSaved.status) {
      setError(false);
      setMessage("Tidak ada perubahan untuk disimpan.");
      return;
    }
    if (!Number.isInteger(progress) || progress < 0 || progress > 100) {
      setError(true);
      setMessage("Progres harus berada di antara 0–100%.");
      return;
    }

    setBusy(true);
    setMessage("Menyimpan perubahan...");
    setError(false);
    const formData = new FormData();
    formData.set("projectId", project.id);
    formData.set("progress", String(progress));
    formData.set("status", status);

    try {
      const result = await updateDesignerProjectProgress(formData);
      setMessage(result.message);
      setError(!result.success);
      if (result.success) {
        setLastSaved({ progress, status });
        router.refresh();
      }
    } catch (saveError) {
      setError(true);
      setMessage(saveError instanceof Error ? saveError.message : "Perubahan belum berhasil disimpan.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalPortal>
      <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
        <section className={styles.progressModal} role="dialog" aria-modal="true" aria-labelledby="progress-dialog-title">
        <header className={styles.progressModalHeader}>
          <div>
            <span className={styles.kicker}>PEMBARUAN PEKERJAAN</span>
            <h2 id="progress-dialog-title">Atur progres & status</h2>
            <p>{project.customer_name} · {project.service_name_snapshot}</p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} className={styles.modalClose} aria-label="Tutup pengaturan progres"><X size={18}/></button>
        </header>

        <div className={styles.progressModalBody}>
          <section className={styles.progressEditor}>
            <div className={styles.progressEditorTop}><span>Progres pengerjaan</span><strong>{progress}%</strong></div>
            <div className={styles.progressTrack}><i style={{ width: `${progress}%` }}/></div>
            <label className={styles.progressRangeLabel}>
              <span>Geser untuk mengatur progres</span>
              <input type="range" min="0" max="100" step="5" value={progress} onChange={(event) => setProgress(Number(event.target.value))}/>
            </label>
            <label className={styles.progressNumberLabel}>
              <span>Atau masukkan angka (%)</span>
              <input type="number" min="0" max="100" step="1" value={progress} onChange={(event) => setProgress(event.target.value === "" ? 0 : Number(event.target.value))}/>
            </label>
          </section>

          <label className={styles.progressStatusField}>
            <span>Status pekerjaan</span>
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              {statuses.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>

          <p className={styles.progressHelp}>Progres dan status yang disimpan akan menjadi pembaruan terbaru pada portal proyek klien.</p>
          {message && <p className={`${styles.progressFeedback} ${error ? styles.progressFeedbackError : styles.progressFeedbackSuccess}`} role="status" aria-live="polite">{message}</p>}
        </div>

        <footer className={styles.progressModalFooter}>
          <button type="button" onClick={onClose} disabled={busy} className={styles.secondaryAction}>Tutup</button>
          <button type="button" onClick={saveChanges} disabled={busy} className={styles.primaryAction}>
            {busy ? <LoaderCircle size={15} className={styles.spin}/> : <CheckCircle2 size={15}/>} {busy ? "Menyimpan..." : "Simpan perubahan"}
          </button>
        </footer>
        </section>
      </div>
    </ModalPortal>
  );
}

/* The task table reuses the existing brief and progress dialogs. Delivery and
 * revision workspaces keep their own focused views and workflows. */
function DesignerTaskRow({
  project,
  canEditProgress,
  onOpen,
}: {
  project: DesignerProject;
  canEditProgress: boolean;
  onOpen: (project: DesignerProject) => void;
}) {
  const [progressDialogOpen, setProgressDialogOpen] = useState(false);
  const progress = displayProgress(project);
  const initials = project.customer_name.trim().split(/\s+/).filter(Boolean)
    .slice(0, 2).map(part => part.charAt(0).toUpperCase()).join("") || "K";
  const statusLabel = statusLabels[project.status] ?? project.status.replaceAll("_", " ");
  const tone = project.status === "completed" ? "completed"
    : project.status === "in_progress" ? "working"
    : project.status === "revision" ? "revision"
    : project.status === "scheduled" ? "scheduled"
    : project.status === "on_hold" ? "paused" : "pending";
  const revisionBlock = project.revisionAwaitingClientApproval ? "Menunggu persetujuan biaya"
    : project.revisionPaymentPending ? "Menunggu pembayaran revisi" : null;

  return (
    <tr>
      <td>
        <button type="button" className={styles.tableClient} onClick={() => onOpen(project)}
          aria-label={`Buka detail proyek ${project.customer_name}`} data-jd-type-exception>
          <span className={styles.tableAvatar} aria-hidden="true" data-jd-type-exception>{initials}</span>
          <strong>{project.customer_name}</strong>
        </button>
      </td>
      <td>
        <div className={styles.tableType}>
          <strong>{project.service_name_snapshot}</strong>
          {project.package_name_snapshot && <small>{project.package_name_snapshot}</small>}
        </div>
      </td>
      <td>
        <div className={styles.tableProgress}>
          <div className={styles.tableProgressTop}>
            <div className={styles.tableProgressTrack} role="progressbar"
              aria-label={`Progres proyek ${project.customer_name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
              <i style={{ width: `${progress}%` }}/>
            </div>
            <strong className={styles.tablePercent}>{progress}%</strong>
          </div>
          <div className={styles.tableProgressMeta}>
            <small data-jd-type-exception>Target: {formatDate(project.target_completion_date)}</small>
            {canEditProgress && <button type="button" className={styles.tableEditProgress}
              data-jd-type-exception onClick={() => setProgressDialogOpen(true)}
              aria-label={`Atur progres dan status proyek ${project.customer_name}`} title="Atur progres & status">
              <SlidersHorizontal size={13} aria-hidden="true"/> Atur
            </button>}
          </div>
        </div>
      </td>
      <td>
        <div className={styles.tableStatusCell}>
          <span className={styles.tableStatus} data-tone={tone} data-jd-type-exception>
            {tone === "completed" ? <CheckCircle2 size={14} aria-hidden="true"/> : <i aria-hidden="true"/>}
            {statusLabel}
          </span>
          {revisionBlock && <small data-jd-type-exception>{revisionBlock}</small>}
        </div>
      </td>
      <td className={styles.tableActionCell}>
        <button type="button" className={styles.tableBriefButton} data-jd-type-exception
          onClick={() => onOpen(project)} aria-label={`Lihat brief proyek ${project.customer_name}`}>
          <FileText size={15} aria-hidden="true"/> Lihat brief
        </button>
        {canEditProgress && progressDialogOpen && <ProgressDialog project={project} onClose={() => setProgressDialogOpen(false)}/>}
      </td>
    </tr>
  );
}

function DesignerProjectCard({
  project,
  canEditProgress,
  onOpen,
  view,
}: {
  project: DesignerProject;
  canEditProgress: boolean;
  onOpen: (project: DesignerProject) => void;
  view: View;
}) {
  const [progressDialogOpen, setProgressDialogOpen] = useState(false);
  const statusLabel = statusLabels[project.status] ?? project.status.replaceAll("_", " ");
  const progressPercent = displayProgress(project);
  const initial = project.customer_name.trim().charAt(0).toUpperCase() || "K";
  const activeRevision = project.revisions
    .filter((revision) => ["submitted", "reviewed", "in_progress", "awaiting_payment_approval"].includes(revision.status))
    .sort((a, b) => b.requested_at.localeCompare(a.requested_at))[0];

  if (view === "revision") {
    return (
      <article className={`${styles.card} ${styles.focusCard}`}>
        <div className={styles.cardTop}>
          <button type="button" className={styles.cardIdentity} onClick={() => onOpen(project)} aria-label={`Buka revisi dari ${project.customer_name}`}>
            <span className={styles.clientAvatar}>{initial}</span>
            <span className={styles.cardIdentityText}>
              <strong>{project.customer_name}</strong>
              <small>{project.service_name_snapshot}</small>
            </span>
          </button>
          <span className={`${styles.statusLabel} ${styles.statusPending}`}>{project.revisionAwaitingClientApproval ? "Menunggu persetujuan biaya" : project.revisionPaymentPending ? "Menunggu pembayaran" : activeRevision?.payment_status === "paid" && activeRevision.status !== "in_progress" ? "Lunas · siap dikerjakan" : activeRevision?.status === "in_progress" ? "Sedang dikerjakan" : activeRevision?.status === "reviewed" ? "Sudah ditinjau" : activeRevision?.status === "awaiting_payment_approval" ? "Menunggu biaya" : "Revisi baru"}</span>
        </div>
        <div className={styles.focusDescription}>
          <strong>{activeRevision ? `Revisi #${activeRevision.revision_number}` : "Permintaan revisi"}</strong>
          <p>{activeRevision?.description || "Proyek berada pada tahap revisi. Buka detail untuk memeriksa keterangan dari klien."}</p>
          {activeRevision && <small>Diajukan {formatDate(activeRevision.requested_at)}{activeRevision.additional_fee > 0 ? ` · Biaya tambahan Rp${Number(activeRevision.additional_fee).toLocaleString("id-ID")}` : ""}</small>}
        </div>
        <div className={styles.cardActions}>
          <button type="button" className={styles.primaryAction} onClick={() => onOpen(project)}><MessageSquareText size={15}/> Buka keterangan revisi</button>
        </div>
      </article>
    );
  }

  if (view === "delivery") {
    const deliveryText = project.revisionAwaitingClientApproval ? "Menunggu persetujuan biaya revisi" : project.revisionPaymentPending ? "Menunggu pembayaran revisi terverifikasi" : project.status === "waiting_final_delivery"
      ? "Pembayaran lunas · menunggu admin mengirim file final melalui WhatsApp"
      : project.status === "waiting_customer_review"
        ? "Preview sudah dikirim · menunggu pemeriksaan klien"
        : project.status === "waiting_final_payment"
          ? "Menunggu pelunasan sebelum file final disiapkan"
          : project.status === "completed"
            ? "Admin telah mengonfirmasi pengiriman file final melalui WhatsApp"
            : project.status === "in_progress" || project.status === "revision"
              ? "Unggah preview desain untuk diperiksa klien"
              : project.status === "waiting_dp_payment"
                ? "Menunggu pembayaran awal"
                : project.status === "scheduled"
                  ? "Menunggu jadwal pengerjaan dimulai"
                  : "Pengiriman belum tersedia";

    return (
      <article className={`${styles.card} ${styles.focusCard}`}>
        <div className={styles.cardTop}>
          <button type="button" className={styles.cardIdentity} onClick={() => onOpen(project)} aria-label={`Buka pengiriman desain untuk ${project.customer_name}`}>
            <span className={styles.clientAvatar}>{initial}</span>
            <span className={styles.cardIdentityText}>
              <strong>{project.customer_name}</strong>
              <small>{project.service_name_snapshot} · {project.package_name_snapshot}</small>
            </span>
          </button>
          <span className={`${styles.statusLabel} ${["waiting_dp_payment", "waiting_final_payment", "waiting_final_delivery", "waiting_customer_review"].includes(project.status) ? styles.statusPending : ""}`}>{statusLabel}</span>
        </div>
        <div className={styles.focusDescription}>
          <strong>Status pengiriman</strong>
          <p>{deliveryText}</p>
        </div>
        <div className={styles.cardActions}>
          <button type="button" className={styles.primaryAction} onClick={() => onOpen(project)}><UploadCloud size={15}/> Buka pengiriman</button>
        </div>
      </article>
    );
  }

  return (
    <article className={styles.card}>
      <div className={styles.cardTop}>
        <button type="button" className={styles.cardIdentity} onClick={() => onOpen(project)} aria-label={`Buka detail proyek ${project.customer_name}`}>
          <span className={styles.clientAvatar}>{initial}</span>
          <span className={styles.cardIdentityText}>
            <strong>{project.customer_name}</strong>
            <small>{project.service_name_snapshot} · {project.package_name_snapshot}</small>
          </span>
        </button>
        <span className={`${styles.statusLabel} ${["waiting_dp_payment", "waiting_final_payment", "waiting_final_delivery", "waiting_customer_review"].includes(project.status) ? styles.statusPending : ""}`}>{statusLabel}</span>
      </div>
      <div className={styles.cardProgress}>
        <div className={styles.cardProgressMeta}><span>Progres pengerjaan</span><strong>{progressPercent}%</strong></div>
        <div className={styles.progressTrack}><i style={{ width: `${progressPercent}%` }}/></div>
        <small>Target selesai: {formatDate(project.target_completion_date)}</small>
      </div>
      <div className={styles.cardActions}>
        <button type="button" className={styles.secondaryAction} onClick={() => onOpen(project)}><FileText size={15}/> Lihat brief</button>
        {canEditProgress && <button type="button" className={styles.primaryAction} onClick={() => setProgressDialogOpen(true)}><SlidersHorizontal size={15}/> Atur progres & status</button>}
      </div>
      {canEditProgress && progressDialogOpen && <ProgressDialog project={project} onClose={() => setProgressDialogOpen(false)}/>}
    </article>
  );
}

export default function DesignerWorkspace({
  projects,
  loadError,
  initialView,
  initialProjectId,
  monthKey,
  readOnly = false,
}: {
  projects: DesignerProject[];
  loadError: string;
  initialView: View;
  initialProjectId?: string;
  monthKey: string;
  readOnly?: boolean;
}) {
  const [selectedProject, setSelectedProject] = useState<DesignerProject | null>(null);
  const [activeTaskTab, setActiveTaskTab] = useState<TaskTab>("tasks");
  const router = useRouter();
  const liveSelectedProject = selectedProject ? projects.find(item => item.id === selectedProject.id) ?? null : null;
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [router]);


  useEffect(() => {
    if (!initialProjectId) return;
    const project = projects.find((item) => item.id === initialProjectId);
    if (project) setSelectedProject(project);
  }, [initialProjectId, projects]);

  const taskProjects = useMemo(() => projects.filter((project) =>
    project.status !== "completed" && projectOverlapsMonth(project, monthKey),
  ), [projects, monthKey]);

  const completedProjects = useMemo(() => projects.filter((project) =>
    project.status === "completed" && projectCompletedInMonth(project, monthKey),
  ), [projects, monthKey]);

  const revisionProjects = useMemo(() => projects
    .map((project) => ({
      ...project,
      revisions: monthKey === "all"
        ? project.revisions
        : project.revisions.filter((revision) => monthOf(revision.requested_at) === monthKey || ["submitted", "reviewed", "in_progress", "awaiting_payment_approval"].includes(revision.status)),
    }))
    .filter((project) => project.revisions.some((revision) => ["awaiting_payment_approval", "submitted", "reviewed", "in_progress"].includes(revision.status))
      || (project.status === "revision" && project.revisions.length === 0 && projectOverlapsMonth(project, monthKey))),
  [projects, monthKey]);

  // The delivery workspace follows the same selected period as the task and revision views.
  const deliveryProjects = useMemo(() => projects.filter((project) => project.status !== "completed" && projectOverlapsMonth(project, monthKey)), [projects, monthKey]);
  const visibleProjects = initialView === "revision"
    ? revisionProjects
    : initialView === "delivery"
      ? deliveryProjects
      : activeTaskTab === "completed" ? completedProjects : taskProjects;
  const waitingPayment = taskProjects.filter((project) => project.status === "waiting_dp_payment").length;
  const sectionTitle = initialView === "revision"
    ? "Permintaan revisi klien"
    : initialView === "delivery"
      ? "Proyek dalam alur pengiriman"
      : activeTaskTab === "completed" ? "Proyek selesai" : "Proyek yang ditugaskan";
  const emptyTitle = initialView === "revision"
    ? "Belum ada permintaan revisi"
    : initialView === "all" && activeTaskTab === "completed"
      ? "Belum ada proyek yang selesai"
      : "Belum ada proyek yang ditugaskan";
  const emptyDescription = initialView === "revision"
    ? "Keterangan revisi dari klien akan muncul di sini setelah diajukan melalui portal."
    : initialView === "all" && activeTaskTab === "completed"
      ? "Proyek akan berpindah ke tab Selesai setelah admin mengonfirmasi pengiriman file final melalui WhatsApp."
      : "Proyek yang ditugaskan admin kepada akun ini akan muncul di sini.";

  return (
    <div className={styles.page}>
      {loadError && <p className={styles.error}>Sebagian data belum dapat dimuat: {loadError}</p>}

      <div className={styles.sectionHead}>
        <div><span className={styles.kicker}>DAFTAR PENUGASAN</span><h2>{sectionTitle}</h2></div>
        <span>{visibleProjects.length} proyek{initialView === "all" && activeTaskTab === "tasks" ? ` · ${waitingPayment} menunggu pembayaran awal` : ""}</span>
      </div>

      {initialView === "all" && (
        <div className={styles.taskTabs} role="tablist" aria-label="Status proyek desainer">
          <button type="button" role="tab" aria-selected={activeTaskTab === "tasks"} onClick={() => setActiveTaskTab("tasks")} className={activeTaskTab === "tasks" ? styles.taskTabActive : ""}>
            <ClipboardList size={15}/> Tugas <span>{taskProjects.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={activeTaskTab === "completed"} onClick={() => setActiveTaskTab("completed")} className={activeTaskTab === "completed" ? styles.taskTabActive : ""}>
            <CheckCircle2 size={15}/> Selesai <span>{completedProjects.length}</span>
          </button>
        </div>
      )}

      {!visibleProjects.length ? (
        <div className={styles.empty}>
          <ClipboardList size={27}/>
          <strong>{emptyTitle}</strong>
          <span>{emptyDescription}</span>
        </div>
      ) : initialView === "all" ? (
        <div className={styles.tablePanel}>
          <div className={styles.tableScroll} role="region" aria-label="Daftar proyek desainer" tabIndex={0}>
            <table className={styles.taskTable} aria-label={sectionTitle}>
              <colgroup>
                <col className={styles.tableColClient}/>
                <col className={styles.tableColType}/>
                <col className={styles.tableColProgress}/>
                <col className={styles.tableColStatus}/>
                <col className={styles.tableColAction}/>
              </colgroup>
              <thead>
                <tr>
                  <th scope="col"><span data-jd-type-exception>Nama klien</span></th>
                  <th scope="col"><span data-jd-type-exception>Tipe desain</span></th>
                  <th scope="col"><span data-jd-type-exception>Progres</span></th>
                  <th scope="col"><span data-jd-type-exception>Status</span></th>
                  <th scope="col" className={styles.tableActionCell}><span data-jd-type-exception>Aksi</span></th>
                </tr>
              </thead>
              <tbody>
                {visibleProjects.map((project) => {
                  const revisionAwaitingClientApproval = project.revisionAwaitingClientApproval;
                  const revisionPaymentPending = project.revisionPaymentPending;
                  const canEditProgress = !readOnly
                    && activeTaskTab === "tasks"
                    && ["scheduled", "in_progress", "revision", "on_hold"].includes(project.status)
                    && !revisionAwaitingClientApproval
                    && !revisionPaymentPending;
                  return <DesignerTaskRow key={project.id} project={project}
                    canEditProgress={canEditProgress} onOpen={setSelectedProject}/>;
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className={styles.list}>
          {visibleProjects.map((project) => (
            <DesignerProjectCard key={project.id} project={project} canEditProgress={false}
              onOpen={setSelectedProject} view={initialView}/>
          ))}
        </div>
      )}

      {liveSelectedProject && <BriefDialog readOnly={readOnly} project={liveSelectedProject} view={initialView} onClose={() => setSelectedProject(null)}/>}
    </div>
  );
}
