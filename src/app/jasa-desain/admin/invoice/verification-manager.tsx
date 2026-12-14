"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronRight, ExternalLink, FileImage, History, LoaderCircle, Wallet, X, XCircle } from "lucide-react";
import { issueFinalInvoice, verifyDesignInvoice } from "./actions";
import { formatIDR } from "../../catalog-data";
import styles from "./verification-manager.module.css";

type ProjectSummary = {
  project_code: string;
  customer_name: string;
  service_name_snapshot: string;
  total_amount: number;
  amount_paid: number;
  status: string;
} | null;

type Row = {
  id: string;
  project_id: string;
  invoice_number: string;
  invoice_type: string;
  amount: number;
  status: string;
  due_date: string | null;
  payment_method: string | null;
  payment_reference: string | null;
  created_at: string;
  verified_at: string | null;
  proofUrl: string | null;
  project: ProjectSummary;
};

type ProjectGroup = { key: string; project: ProjectSummary; rows: Row[] };
type ProjectToInvoice = {
  id: string;
  project_code: string;
  customer_name: string;
  service_name_snapshot: string;
  total_amount: number;
  amount_paid: number;
  status: string;
};
type Tab = "active" | "verification" | "history";

function formatDate(value: string | null) {
  if (!value) return "Tanggal tidak tercatat";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: value.length === 10 ? undefined : "short", timeZone: "Asia/Jakarta" }).format(date);
}

function invoiceLabel(type: string) {
  if (type === "full") return "Pembayaran penuh";
  if (type === "dp") return "DP awal";
  if (type === "final") return "Pelunasan";
  if (type === "revision") return "Revisi tambahan";
  return type;
}

function groupByProject(rows: Row[]): ProjectGroup[] {
  const groups = new Map<string, ProjectGroup>();
  for (const row of rows) {
    const key = row.project_id || row.id;
    const current = groups.get(key);
    if (current) current.rows.push(row);
    else groups.set(key, { key, project: row.project, rows: [row] });
  }
  return Array.from(groups.values());
}

function ProjectCardHeader({ project, rows = [] }: { project: ProjectSummary; rows?: Row[] }) {
  const total = Number(project?.total_amount ?? 0);
  const paid = Number(project?.amount_paid ?? 0);
  const remaining = Math.max(total - paid, 0);
  return (
    <header className={styles.projectHeader}>
      <div className={styles.projectIdentity}>
        <strong>{project?.customer_name ?? "Konsumen"}</strong>
        <small>{project?.project_code ?? rows[0]?.invoice_number ?? "Proyek"} · {project?.service_name_snapshot ?? "Jasa Desain"}</small>
      </div>
      {project && <div className={styles.projectTotals}>
        <span><small>Total</small><b>{formatIDR(total)}</b></span>
        <span><small>Dibayar</small><b>{formatIDR(paid)}</b></span>
        <span><small>Sisa</small><b>{formatIDR(remaining)}</b></span>
      </div>}
    </header>
  );
}

export default function InvoiceVerificationManager({ projectsToInvoice, activeRows, rows, historyRows }: { projectsToInvoice: ProjectToInvoice[]; activeRows: Row[]; rows: Row[]; historyRows: Row[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(rows.length ? "verification" : activeRows.length || projectsToInvoice.length ? "active" : "history");
  const [busy, startTransition] = useTransition();
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [selectedHistoryGroup, setSelectedHistoryGroup] = useState<ProjectGroup | null>(null);

  const activeGroups = useMemo(() => groupByProject(activeRows), [activeRows]);
  const verificationGroups = useMemo(() => groupByProject(rows), [rows]);
  const historyGroups = useMemo(() => groupByProject(historyRows), [historyRows]);

  function runDecision(formData: FormData, id: string, decision: "approve" | "reject") {
    formData.set("invoiceId", id);
    formData.set("decision", decision);
    startTransition(async () => {
      const result = await verifyDesignInvoice(formData);
      setMessages((old) => ({ ...old, [id]: result.message }));
      if (result.success) router.refresh();
    });
  }

  function decide(event: React.FormEvent<HTMLFormElement>, id: string, decision: "approve" | "reject") {
    event.preventDefault();
    runDecision(new FormData(event.currentTarget), id, decision);
  }

  function issueInvoice(projectId: string) {
    if (busy) return;
    startTransition(async () => {
      const result = await issueFinalInvoice(projectId);
      setMessages((old) => ({ ...old, [`issue:${projectId}`]: result.message }));
      if (result.success) router.refresh();
    });
  }

  return (
    <div
      className={styles.manager}
      onKeyDown={(event) => {
        if (event.key === "Escape" && selectedHistoryGroup) setSelectedHistoryGroup(null);
      }}
    >
      <div className={styles.tabs} role="tablist" aria-label="Status pembayaran">
        <button type="button" role="tab" aria-selected={tab === "active"} className={tab === "active" ? styles.activeTab : ""} onClick={() => setTab("active")}>
          <Wallet size={16} /> Tagihan aktif <span>{activeGroups.length + projectsToInvoice.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "verification"} className={tab === "verification" ? styles.activeTab : ""} onClick={() => setTab("verification")}>
          <FileImage size={16} /> Verifikasi <span>{verificationGroups.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "history"} className={tab === "history" ? styles.activeTab : ""} onClick={() => setTab("history")}>
          <History size={16} /> Riwayat <span>{historyGroups.length}</span>
        </button>
      </div>

      {tab === "active" ? (
        activeGroups.length || projectsToInvoice.length ? <div className={styles.list}>
          {projectsToInvoice.map((project) => (
            <article className={styles.card} key={project.id}>
              <ProjectCardHeader project={project} />
              <div className={styles.invoiceItems}>
                <section className={styles.invoiceItem}>
                  <div className={styles.invoiceTop}>
                    <div><strong>Invoice pelunasan belum diterbitkan</strong><small>Desain sudah disetujui · Sisa tagihan siap ditagihkan</small></div>
                    <div className={styles.invoiceAmountBlock}><b>{formatIDR(Math.max(Number(project.total_amount) - Number(project.amount_paid), 0))}</b><span className={`${styles.status} ${styles.statusWaiting}`}>Perlu diterbitkan</span></div>
                  </div>
                  <button type="button" className={styles.issueButton} disabled={busy} onClick={() => issueInvoice(project.id)}>
                    {busy ? <LoaderCircle size={14} className="animate-spin"/> : <Wallet size={14}/>} Terbitkan invoice pelunasan
                  </button>
                  {messages[`issue:${project.id}`] && <small className={styles.message}>{messages[`issue:${project.id}`]}</small>}
                </section>
              </div>
            </article>
          ))}
          {activeGroups.map((group) => (
            <article className={styles.card} key={group.key}>
              <ProjectCardHeader project={group.project} rows={group.rows} />
              <div className={styles.invoiceItems}>
                {group.rows.map((row) => (
                  <section className={styles.invoiceItem} key={row.id}>
                    <div className={styles.invoiceTop}>
                      <div><strong>{invoiceLabel(row.invoice_type)}</strong><small>{row.invoice_number} · Jatuh tempo {formatDate(row.due_date)}</small></div>
                      <div className={styles.invoiceAmountBlock}><b>{formatIDR(row.amount)}</b><span className={`${styles.status} ${row.status === "rejected" ? styles.statusRejected : styles.statusWaiting}`}>{row.status === "rejected" ? "Bukti ditolak" : "Menunggu pembayaran"}</span></div>
                    </div>
                    {row.payment_reference && <p className={styles.historyNote}>Catatan admin: {row.payment_reference}</p>}
                    {row.status === "rejected" && <p className={styles.activeHint}>Klien dapat mengirim ulang bukti pembayaran melalui portal.</p>}
                  </section>
                ))}
              </div>
            </article>
          ))}
        </div> : <div className={styles.empty}><CheckCircle2 size={28}/><strong>Tidak ada tagihan aktif</strong><span>Tagihan DP dan pelunasan yang menunggu pembayaran akan muncul di sini.</span></div>
      ) : tab === "verification" ? (
        verificationGroups.length ? <div className={styles.list}>
          {verificationGroups.map((group) => (
            <article className={styles.card} key={group.key}>
              <ProjectCardHeader project={group.project} rows={group.rows} />
              <div className={styles.invoiceItems}>
                {group.rows.map((row) => (
                  <section className={styles.invoiceItem} key={row.id}>
                    <div className={styles.invoiceTop}>
                      <div><strong>{invoiceLabel(row.invoice_type)}</strong><small>{row.invoice_number} · Metode: {row.payment_method || "Tidak tercatat"}</small></div>
                      <div className={styles.invoiceAmountBlock}><b>{formatIDR(row.amount)}</b><span className={`${styles.status} ${styles.statusSubmitted}`}>Menunggu verifikasi</span></div>
                    </div>
                    {row.proofUrl ? <a href={row.proofUrl} target="_blank" rel="noreferrer" className={styles.proof}>Lihat bukti pembayaran <ExternalLink size={14}/></a> : <p className={styles.noProof}>File bukti tidak tersedia.</p>}
                    <form className={styles.actions} onSubmit={(event) => decide(event, row.id, "approve")}>
                      <input name="note" maxLength={300} placeholder="Catatan verifikasi (opsional)" />
                      <button disabled={busy} type="submit">{busy ? <LoaderCircle size={14} className="animate-spin"/> : <CheckCircle2 size={14}/>} Verifikasi</button>
                      <button disabled={busy} type="button" className={styles.reject} onClick={(event) => { const form = event.currentTarget.form; if (form) runDecision(new FormData(form), row.id, "reject"); }}>
                        <XCircle size={14}/> Tolak
                      </button>
                    </form>
                    {messages[row.id] && <small className={styles.message}>{messages[row.id]}</small>}
                  </section>
                ))}
              </div>
            </article>
          ))}
        </div> : <div className={styles.empty}><CheckCircle2 size={28}/><strong>Tidak ada pembayaran yang menunggu verifikasi</strong><span>Bukti pembayaran yang dikirim klien akan muncul di sini.</span></div>
      ) : (
        historyGroups.length ? <div className={styles.list}>
          {historyGroups.map((group) => (
            <article
              className={`${styles.card} ${styles.historyCard}`}
              key={group.key}
              role="button"
              tabIndex={0}
              aria-haspopup="dialog"
              aria-label={`Lihat riwayat transaksi ${group.project?.customer_name ?? "konsumen"}`}
              onClick={() => setSelectedHistoryGroup(group)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setSelectedHistoryGroup(group);
                }
              }}
            >
              <ProjectCardHeader project={group.project} rows={group.rows} />
              <div className={styles.historyCardFooter}>
                <span><History size={13}/> {group.rows.length} transaksi terverifikasi</span>
                <span className={styles.historyOpen}>Lihat transaksi <ChevronRight size={14}/></span>
              </div>
            </article>
          ))}
        </div> : <div className={styles.empty}><History size={28}/><strong>Belum ada riwayat pembayaran</strong><span>Pembayaran yang telah diverifikasi akan tersimpan di sini.</span></div>
      )}

      {selectedHistoryGroup && (
        <div
          className={styles.modalBackdrop}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedHistoryGroup(null);
          }}
        >
          <section
            className={styles.historyDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="history-dialog-title"
          >
            <header className={styles.dialogHeader}>
              <div>
                <span className={styles.dialogEyebrow}>RIWAYAT PEMBAYARAN</span>
                <h2 id="history-dialog-title">{selectedHistoryGroup.project?.customer_name ?? "Konsumen"}</h2>
                <p>{selectedHistoryGroup.project?.project_code ?? "Proyek"} · {selectedHistoryGroup.project?.service_name_snapshot ?? "Jasa Desain"}</p>
              </div>
              <button type="button" className={styles.dialogClose} aria-label="Tutup riwayat transaksi" autoFocus onClick={() => setSelectedHistoryGroup(null)}>
                <X size={18}/>
              </button>
            </header>
            <div className={styles.dialogContent}>
              <div className={styles.dialogSectionHeading}>
                <strong>Rincian transaksi</strong>
                <span>{selectedHistoryGroup.rows.length} transaksi</span>
              </div>
              {selectedHistoryGroup.rows.map((row) => (
                <section className={styles.invoiceItem} key={row.id}>
                  <div className={styles.invoiceTop}>
                    <div><strong className={styles.historyInvoiceTitle}>{invoiceLabel(row.invoice_type)}</strong><small>{row.invoice_number} · {row.payment_method || "Metode tidak tercatat"}</small></div>
                    <div className={styles.invoiceAmountBlock}><b>{formatIDR(row.amount)}</b><span className={`${styles.status} ${styles.statusPaid}`}>Terverifikasi</span></div>
                  </div>
                  <div className={styles.historyMeta}>{formatDate(row.verified_at ?? row.created_at)}</div>
                  {row.payment_reference && <p className={styles.historyNote}>Catatan admin: {row.payment_reference}</p>}
                  {row.proofUrl && <a href={row.proofUrl} target="_blank" rel="noreferrer" className={styles.proof}>Lihat bukti pembayaran <ExternalLink size={14}/></a>}
                </section>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
