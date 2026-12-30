"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Download,
  Eye,
  FileImage,
  FileText,
  Images,
  MessageSquareText,
  X,
} from "lucide-react";
import { safeReferenceLinks } from "@/lib/jasa-desain/revision-billing";
import styles from "./design-workspace.module.css";

type DesignFile = {
  id: string;
  file_category: "preview" | "final";
  file_name: string;
  mime_type: string;
  file_size: number;
  visible_to_customer: boolean;
  created_at: string;
  url: string | null;
};

type Revision = {
  id: string;
  revision_number: number;
  description: string;
  additional_fee: number;
  status: string;
  requested_at: string;
  payment_status?: string | null;
  attachment_paths?: string[] | null;
};

type Project = {
  id: string;
  project_code: string;
  customer_name: string;
  service_name_snapshot: string;
  status: string;
  progress_percent: number;
  designer_name: string | null;
  files: DesignFile[];
  revisions: Revision[];
};

type Tab = "results" | "revisions";

const statusLabels: Record<string, string> = {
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

const revisionLabels: Record<string, string> = {
  submitted: "Baru diajukan",
  reviewed: "Ditinjau admin",
  awaiting_payment_approval: "Menunggu persetujuan biaya",
  in_progress: "Sedang dikerjakan",
  completed: "Selesai",
  rejected: "Dibatalkan/ditolak",
};

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));
}

function sizeLabel(value: number) {
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

function statusClass(status: string) {
  if (["waiting_customer_review", "submitted", "awaiting_payment_approval"].includes(status)) return styles.statusAttention;
  if (status === "completed") return styles.statusSuccess;
  if (status === "waiting_final_delivery") return styles.statusAttention;
  return styles.statusNeutral;
}

export default function DesignWorkspace({
  projects,
  initialTab = "results",
  periodLabel,
  loadError,
}: {
  projects: Project[];
  initialTab?: Tab;
  periodLabel: string;
  loadError?: string | null;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [selected, setSelected] = useState<Project | null>(null);
  const router = useRouter();

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!selected) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [selected]);

  function changeTab(next: Tab) {
    setTab(next);
    const params = new URLSearchParams(window.location.search);
    if (next === "revisions") params.set("tab", "revisi");
    else params.delete("tab");
    const query = params.toString();
    router.replace(query ? `/jasa-desain/admin/hasil-desain?${query}` : "/jasa-desain/admin/hasil-desain", { scroll: false });
  }

  const resultProjects = projects.filter((project) => project.files.length > 0);
  const revisionProjects = projects.filter((project) => project.revisions.length > 0);
  const visibleProjects = tab === "results" ? resultProjects : revisionProjects;

  return (
    <section className={styles.workspace}>
      <div className={styles.pageHeading}>
        <div>
          <h1>Hasil desain & revisi</h1>
          <p>Kelola hasil unggahan desainer dan pantau revisi klien dalam satu tempat.</p>
        </div>
        <span className={styles.period}><CalendarDays size={14} /> {periodLabel}</span>
      </div>

      {loadError && <p className={styles.error}>{loadError}</p>}

      <div className={styles.tabs} role="tablist" aria-label="Hasil desain dan pengawasan revisi">
        <button type="button" role="tab" aria-selected={tab === "results"} className={tab === "results" ? styles.tabActive : ""} onClick={() => changeTab("results")}>
          <Images size={16} /> Hasil desain <span>{resultProjects.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "revisions"} className={tab === "revisions" ? styles.tabActive : ""} onClick={() => changeTab("revisions")}>
          <MessageSquareText size={16} /> Pengawasan revisi <span>{revisionProjects.length}</span>
        </button>
      </div>

      {!visibleProjects.length ? (
        <div className={styles.empty}>
          {tab === "results" ? <Images size={30} /> : <MessageSquareText size={30} />}
          <strong>{tab === "results" ? "Belum ada hasil desain" : "Belum ada data revisi"}</strong>
          <span>{tab === "results" ? "Proyek yang memiliki preview atau arsip final akan tampil sebagai satu kartu di sini." : "Pengajuan revisi dari klien akan dikelompokkan berdasarkan proyek."}</span>
        </div>
      ) : (
        <div className={styles.projectGrid}>
          {visibleProjects.map((project) => {
            const previewCount = project.files.filter((file) => file.file_category === "preview").length;
            const finalCount = project.files.filter((file) => file.file_category === "final").length;
            const latestRevision = project.revisions[0];
            return (
              <button type="button" key={project.id} className={styles.projectCard} onClick={() => setSelected(project)}>
                <span className={styles.cardTop}>
                  <span className={styles.projectIcon}>{tab === "results" ? <FileImage size={19} /> : <MessageSquareText size={19} />}</span>
                  <span className={`${styles.status} ${statusClass(tab === "results" ? project.status : latestRevision?.status ?? project.status)}`}>
                    {tab === "results" ? statusLabels[project.status] ?? project.status : revisionLabels[latestRevision?.status ?? ""] ?? latestRevision?.status}
                  </span>
                </span>
                <span className={styles.projectName}>{project.customer_name}</span>
                <span className={styles.projectType}>{project.service_name_snapshot}</span>
                <span className={styles.projectCode}>{project.project_code}</span>
                <span className={styles.cardDivider} />
                {tab === "results" ? (
                  <span className={styles.cardMeta}>
                    <span>{previewCount} preview</span><span>{finalCount} arsip final</span>
                  </span>
                ) : (
                  <span className={styles.cardMeta}>
                    <span>{project.revisions.length} pengajuan revisi</span>
                    <span>{latestRevision ? dateLabel(latestRevision.requested_at) : ""}</span>
                  </span>
                )}
                <span className={styles.cardFooter}><span>Desainer: {project.designer_name || "Belum ditetapkan"}</span><span className={styles.detailAction}><Eye size={14} /> Detail</span></span>
              </button>
            );
          })}
        </div>
      )}

      {selected && (
        <div className={styles.backdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
          <section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="design-project-title">
            <header className={styles.modalHeader}>
              <div>
                <span className={styles.kicker}>{tab === "results" ? "HASIL DESAIN PROYEK" : "RIWAYAT REVISI PROYEK"}</span>
                <h2 id="design-project-title">{selected.customer_name}</h2>
                <p>{selected.project_code} · {selected.service_name_snapshot} · {selected.designer_name || "Belum ada desainer"}</p>
              </div>
              <button type="button" className={styles.close} onClick={() => setSelected(null)} aria-label="Tutup detail"><X size={19} /></button>
            </header>
            <div className={styles.modalBody}>
              {tab === "results" ? (
                selected.files.length ? <div className={styles.fileGrid}>
                  {selected.files.map((file) => {
                    const imageFile = file.mime_type.startsWith("image/") && Boolean(file.url);
                    return <article className={styles.fileCard} key={file.id}>
                      <div className={styles.filePreview}>
                        {imageFile ? (
                          // Signed URL is created server-side for this authenticated admin session.
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={file.url!} alt={file.file_name} />
                        ) : file.mime_type === "application/pdf" && file.url ? (
                          <iframe src={file.url} title={`Pratinjau ${file.file_name}`} className={styles.pdfPreview} />
                        ) : file.mime_type === "application/pdf" ? <FileText size={36} /> : <FileImage size={36} />}
                      </div>
                      <div className={styles.fileContent}>
                        <div className={styles.fileMeta}><span className={file.file_category === "preview" ? styles.previewTag : styles.finalTag}>{file.file_category === "preview" ? "Preview desain" : "Arsip final internal"}</span><small>{sizeLabel(Number(file.file_size))}</small></div>
                        <strong className={styles.fileName}>{file.file_name}</strong>
                        <p>{dateLabel(file.created_at)} · {file.visible_to_customer ? "Terlihat oleh klien" : "Internal admin"}</p>
                        {file.url ? <div className={styles.fileActions}>
                          <a href={file.url} target="_blank" rel="noopener noreferrer"><Eye size={14} /> Lihat file</a>
                          <a href={file.url} target="_blank" rel="noopener noreferrer" aria-label={`Unduh ${file.file_name}`}><Download size={14} /></a>
                        </div> : <small className={styles.fileError}>Tautan file tidak dapat dibuat. Periksa bucket Storage.</small>}
                      </div>
                    </article>;
                  })}
                </div> : <p className={styles.emptyInline}>Belum ada file untuk proyek ini.</p>
              ) : (
                selected.revisions.length ? <div className={styles.revisionList}>
                  {selected.revisions.map((revision) => (
                    <article className={styles.revisionCard} key={revision.id}>
                      <div className={styles.revisionHeader}>
                        <strong>Revisi #{revision.revision_number}</strong>
                        <span className={`${styles.status} ${statusClass(revision.status)}`}>{revisionLabels[revision.status] ?? revision.status.replaceAll("_", " ")}</span>
                      </div>
                      <p>{revision.description}</p>
                      {safeReferenceLinks(revision.attachment_paths).map((url,index) => <p key={url+index}><a href={url} target="_blank" rel="noopener noreferrer" className="underline">Buka referensi {index+1}</a></p>)}
                      {revision.additional_fee > 0 && revision.status !== "rejected" && <small>{revision.payment_status === "paid" ? "Biaya lunas terverifikasi" : revision.payment_status === "proof_submitted" ? "Bukti menunggu verifikasi" : revision.status === "awaiting_payment_approval" ? "Menunggu persetujuan biaya" : "Biaya belum lunas"}</small>}
                      <div className={styles.revisionMeta}><span>{dateLabel(revision.requested_at)}</span>{revision.additional_fee > 0 && <strong>Biaya tambahan Rp{Number(revision.additional_fee).toLocaleString("id-ID")}</strong>}</div>
                    </article>
                  ))}
                </div> : <p className={styles.emptyInline}>Belum ada pengajuan revisi.</p>
              )}
            </div>
            <footer className={styles.modalFooter}><span>Status proyek: {statusLabels[selected.status] ?? selected.status}</span><button type="button" onClick={() => setSelected(null)}>Tutup detail</button></footer>
          </section>
        </div>
      )}
    </section>
  );
}
