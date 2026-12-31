"use client";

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
  UserRound,
  X,
} from "lucide-react";
import { updateDesignerProjectProgress } from "./actions";
import { downloadDesignerBriefPdf } from "./designer-brief-pdf";
import type { DesignerProject } from "./designer-data";
import styles from "./designer-workspace.module.css";

type View = "all";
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
  waiting_customer_review: "Menunggu ACC via WhatsApp",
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

function BriefDialog({ project, onClose }: { project: DesignerProject; onClose: () => void }) {
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfMessage, setPdfMessage] = useState("");
  const entries = briefEntries(project);
  const waitingDp = project.status === "waiting_dp_payment";
  const waitingFinalPayment = project.status === "waiting_final_payment";
  const waitingReview = project.status === "waiting_customer_review";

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

        <div className={styles.modalActions}>
          <button type="button" onClick={downloadPdf} disabled={pdfBusy} className={styles.pdfButton}>
            {pdfBusy ? <LoaderCircle size={15} className={styles.spin}/> : <Download size={15}/>} {pdfBusy ? "Membuat PDF..." : "Unduh brief PDF"}
          </button>
          {pdfMessage && <span role="status">{pdfMessage}</span>}
        </div>

        <div className={styles.modalBody}>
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

              {(waitingDp || waitingReview || waitingFinalPayment) && (
                <section className={styles.briefSection}>
                  <h3><LockKeyhole size={15}/> Status akses pekerjaan</h3>
                  <div className={styles.lockedNotice}>
                    {waitingDp && "Pengerjaan dibuka setelah pembayaran awal (DP atau penuh) diverifikasi admin."}
                    {waitingReview && "Diskusi preview dan revisi dilakukan melalui WhatsApp."}
                    {waitingFinalPayment && "ACC klien telah dikonfirmasi admin. Menunggu pelunasan konsumen diverifikasi sebelum admin mengirim file final."}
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
  const [status, setStatus] = useState(project.status === "waiting_customer_review" ? "in_progress" : project.status);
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
          {progress === 100 && <div className="grid gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-xs text-green-900">
            <p>Progres 100%. Kirim preview dan diskusikan revisi dengan admin melalui WhatsApp. Simpan progres sebelum mengabari admin.</p>
            {lastSaved.progress === 100 && lastSaved.status === status && !busy
              ? <a className={styles.primaryAction} href={`https://wa.me/6281270885153?text=${encodeURIComponent(`Halo Admin Kiki Kreator, saya ${project.designer_name}. Progres desain untuk ${project.customer_name} (${project.service_name_snapshot} · ${project.package_name_snapshot}) sudah 100%. Mohon tindak lanjuti preview dan ACC klien melalui WhatsApp.`)}`} target="_blank" rel="noopener noreferrer"><MessageSquareText size={15}/> Kabari Admin via WhatsApp</a>
              : <button type="button" disabled className={styles.secondaryAction}>Kabari Admin via WhatsApp</button>}
          </div>}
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
          {progress === 100 && canEditProgress && <small>ACC melalui WhatsApp</small>}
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

  const visibleProjects = activeTaskTab === "completed" ? completedProjects : taskProjects;
  const waitingPayment = taskProjects.filter((project) => project.status === "waiting_dp_payment").length;
  const sectionTitle = activeTaskTab === "completed" ? "Proyek selesai" : "Proyek yang ditugaskan";
  const emptyTitle = activeTaskTab === "completed" ? "Belum ada proyek yang selesai" : "Belum ada proyek yang ditugaskan";
  const emptyDescription = activeTaskTab === "completed"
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
      ) : (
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
                  const canEditProgress = !readOnly
                    && activeTaskTab === "tasks"
                    && ["scheduled", "in_progress", "revision", "on_hold", "waiting_customer_review"].includes(project.status);
                  return <DesignerTaskRow key={project.id} project={project}
                    canEditProgress={canEditProgress} onOpen={setSelectedProject}/>;
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {liveSelectedProject && <BriefDialog project={liveSelectedProject} onClose={() => setSelectedProject(null)}/>}
    </div>
  );
}
