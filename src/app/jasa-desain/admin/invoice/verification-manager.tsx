"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ExternalLink, Eye, FileImage, History, LoaderCircle, Wallet, X, XCircle } from "lucide-react";
import { issueFinalInvoice, verifyDesignInvoice } from "./actions";
import { formatIDR } from "../../catalog-data";
import styles from "./verification-manager.module.css";
import projectStyles from "../proyek/project-admin-manager.module.css";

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
type DisplayGroup = ProjectGroup & { toInvoice?: ProjectToInvoice };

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

// Keep one row per project, even when the project has both an existing
// outstanding invoice and a final invoice that still needs to be issued.
function mergeActiveGroups(rows: Row[], projectsToInvoice: ProjectToInvoice[]): DisplayGroup[] {
  const grouped = groupByProject(rows);
  const byProject = new Map(grouped.map((group) => [group.key, group]));
  const issuanceProjects = new Set(projectsToInvoice.map((project) => project.id));
  return [
    ...projectsToInvoice.map((project) => ({
      key: project.id,
      project: byProject.get(project.id)?.project ?? project,
      rows: byProject.get(project.id)?.rows ?? [],
      toInvoice: project,
    })),
    ...grouped.filter((group) => !issuanceProjects.has(group.key)),
  ];
}

function projectAmounts(project: ProjectSummary) {
  if (!project) return null;
  const total = Number(project.total_amount ?? 0);
  const paid = Number(project.amount_paid ?? 0);
  return { total, paid, remaining: Math.max(total - paid, 0) };
}

function GroupStatus({ group, tab }: { group: DisplayGroup; tab: Tab }) {
  if (tab === "history") return <>
    <span className={`${projectStyles.status} ${projectStyles.statusSuccess}`}>Terverifikasi</span>
    <small className={projectStyles.packageCell}>{group.rows.length} transaksi</small>
  </>;
  if (tab === "verification") return <>
    <span className={`${projectStyles.status} ${projectStyles.statusAttention}`}>Menunggu verifikasi</span>
    <small className={projectStyles.packageCell}>{group.rows.length} bukti · {formatIDR(group.rows.reduce((sum, row) => sum + Number(row.amount || 0), 0))}</small>
  </>;
  const hasRejected = group.rows.some((row) => row.status === "rejected");
  return <>
    <span className={`${projectStyles.status} ${group.toInvoice ? projectStyles.statusAttention : hasRejected ? styles.statusRejected : projectStyles.statusAttention}`}>
      {group.toInvoice ? "Perlu diterbitkan" : hasRejected ? "Bukti ditolak" : "Menunggu pembayaran"}
    </span>
    <small className={projectStyles.packageCell}>
      {group.rows.length ? `${group.rows.length} tagihan` : "Invoice pelunasan"}
      {group.toInvoice && group.rows.length ? " + invoice pelunasan" : ""}
      {group.toInvoice && hasRejected ? " · Ada bukti ditolak" : ""}
    </small>
  </>;
}

export default function InvoiceVerificationManager({ projectsToInvoice, activeRows, rows, historyRows }: { projectsToInvoice: ProjectToInvoice[]; activeRows: Row[]; rows: Row[]; historyRows: Row[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(rows.length ? "verification" : activeRows.length || projectsToInvoice.length ? "active" : "history");
  const [busy, startTransition] = useTransition();
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState("");
  const [selected, setSelected] = useState<{ tab: Tab; group: DisplayGroup } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const lastTrigger = useRef<HTMLButtonElement | null>(null);

  const activeGroups = useMemo(() => mergeActiveGroups(activeRows, projectsToInvoice), [activeRows, projectsToInvoice]);
  const verificationGroups = useMemo<DisplayGroup[]>(() => groupByProject(rows), [rows]);
  const historyGroups = useMemo<DisplayGroup[]>(() => groupByProject(historyRows), [historyRows]);
  const visibleGroups = tab === "active" ? activeGroups : tab === "verification" ? verificationGroups : historyGroups;
  const selectedGroup: DisplayGroup | null = selected
    ? (selected.tab === "active" ? activeGroups : selected.tab === "verification" ? verificationGroups : historyGroups)
        .find((group) => group.key === selected.group.key) ?? selected.group
    : null;
  const selectedAmounts = projectAmounts(selectedGroup?.project ?? null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!selected || !dialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
      lastTrigger.current?.focus({ preventScroll: true });
    };
  }, [selected]);

  function openGroup(group: DisplayGroup, trigger: HTMLButtonElement | null) {
    lastTrigger.current = trigger;
    setMessages({});
    setSelected({ tab, group });
  }

  function closeGroup() {
    if (!busy) setSelected(null);
  }

  function runDecision(formData: FormData, id: string, decision: "approve" | "reject") {
    if (busy) return;
    formData.set("invoiceId", id);
    formData.set("decision", decision);
    setFeedback("");
    setMessages((old) => ({ ...old, [id]: "" }));
    startTransition(async () => {
      try {
        const result = await verifyDesignInvoice(formData);
        if (result.success) {
          setFeedback(result.message);
          setSelected(null);
          router.refresh();
        } else setMessages((old) => ({ ...old, [id]: result.message }));
      } catch {
        setMessages((old) => ({ ...old, [id]: "Hasil verifikasi belum dapat dipastikan. Muat ulang halaman untuk memeriksa status pembayaran." }));
      }
    });
  }

  function decide(event: React.FormEvent<HTMLFormElement>, id: string, decision: "approve" | "reject") {
    event.preventDefault();
    runDecision(new FormData(event.currentTarget), id, decision);
  }

  function issueInvoice(projectId: string) {
    if (busy) return;
    setFeedback("");
    const key = `issue:${projectId}`;
    setMessages((old) => ({ ...old, [key]: "" }));
    startTransition(async () => {
      try {
        const result = await issueFinalInvoice(projectId);
        if (result.success) {
          setFeedback(result.message);
          setSelected(null);
          router.refresh();
        } else setMessages((old) => ({ ...old, [key]: result.message }));
      } catch {
        setMessages((old) => ({ ...old, [key]: "Penerbitan invoice belum dapat dipastikan. Muat ulang halaman untuk memeriksa status tagihan." }));
      }
    });
  }

  return (
    <div className={styles.manager}>
      <div className={`${projectStyles.tabs} ${styles.paymentTabs}`} role="tablist" aria-label="Status pembayaran">
        <button type="button" role="tab" aria-selected={tab === "active"} className={tab === "active" ? projectStyles.tabActive : ""} onClick={() => setTab("active")}>
          <Wallet size={16}/> Tagihan aktif <span>{activeGroups.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "verification"} className={tab === "verification" ? projectStyles.tabActive : ""} onClick={() => setTab("verification")}>
          <FileImage size={16}/> Verifikasi <span>{verificationGroups.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "history"} className={tab === "history" ? projectStyles.tabActive : ""} onClick={() => setTab("history")}>
          <History size={16}/> Riwayat <span>{historyGroups.length}</span>
        </button>
      </div>

      {feedback && <p className={styles.feedbackBanner} role="status">{feedback}</p>}
      {visibleGroups.length ? (
        <div className={`${projectStyles.tableWrap} ${styles.tableScroll}`} role="region" aria-label={tab === "active" ? "Daftar tagihan aktif" : tab === "verification" ? "Daftar verifikasi pembayaran" : "Riwayat pembayaran"} tabIndex={0}>
          <table className={`${projectStyles.table} ${styles.paymentTable}`}>
            <thead><tr>
              <th scope="col">Klien / proyek</th>
              <th scope="col">Jenis desain</th>
              <th scope="col" className={styles.moneyCell}>Total proyek</th>
              <th scope="col" className={styles.moneyCell}>Dibayar</th>
              <th scope="col" className={styles.moneyCell}>Sisa</th>
              <th scope="col">{tab === "history" ? "Transaksi" : tab === "verification" ? "Verifikasi" : "Tagihan"}</th>
              <th scope="col" aria-label="Aksi"/>
            </tr></thead>
            <tbody>
              {visibleGroups.map((group) => {
                const amounts = projectAmounts(group.project);
                const customer = group.project?.customer_name ?? "Konsumen";
                return (
                  <tr key={group.key} onClick={(event) => openGroup(group, event.currentTarget.querySelector<HTMLButtonElement>("button"))}>
                    <td><button type="button" className={projectStyles.projectButton} aria-haspopup="dialog" onClick={(event) => { event.stopPropagation(); openGroup(group, event.currentTarget); }}>
                      <strong>{customer}</strong>
                      <small>{group.project?.project_code ?? group.rows[0]?.invoice_number ?? "Proyek"}</small>
                    </button></td>
                    <td><span className={projectStyles.serviceCell}>{group.project?.service_name_snapshot ?? "Jasa Desain"}</span></td>
                    <td className={styles.moneyCell}>{amounts ? formatIDR(amounts.total) : "—"}</td>
                    <td className={styles.moneyCell}>{amounts ? formatIDR(amounts.paid) : "—"}</td>
                    <td className={`${styles.moneyCell} ${amounts && amounts.remaining === 0 ? styles.settled : ""}`}>{amounts ? formatIDR(amounts.remaining) : "—"}</td>
                    <td><GroupStatus group={group} tab={tab}/></td>
                    <td><button type="button" className={projectStyles.detailButton} aria-haspopup="dialog" aria-label={`Lihat ${tab === "history" ? "transaksi" : "detail pembayaran"} ${customer}`} onClick={(event) => { event.stopPropagation(); openGroup(group, event.currentTarget); }}>
                      <Eye size={14}/> {tab === "history" ? "Lihat transaksi" : "Detail"}
                    </button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={projectStyles.empty} role="status">
          {tab === "history" ? <History size={28}/> : <CheckCircle2 size={28}/>}
          <strong>{tab === "active" ? "Tidak ada tagihan aktif" : tab === "verification" ? "Tidak ada pembayaran yang menunggu verifikasi" : "Belum ada riwayat pembayaran"}</strong>
          <span>{tab === "active" ? "Tagihan DP dan pelunasan yang menunggu pembayaran akan muncul di sini." : tab === "verification" ? "Bukti pembayaran yang dikirim klien akan muncul di sini." : "Pembayaran yang telah diverifikasi akan tersimpan di sini."}</span>
        </div>
      )}

      {selected && selectedGroup && (
        <dialog ref={dialogRef} className={styles.paymentDialog} aria-labelledby="payment-dialog-title"
          onCancel={(event) => { event.preventDefault(); closeGroup(); }}
          onClick={(event) => { if (event.target === event.currentTarget) closeGroup(); }}>
          <header className={styles.dialogHeader}>
            <div>
              <span className={styles.dialogEyebrow}>{selected.tab === "history" ? "RIWAYAT PEMBAYARAN" : selected.tab === "verification" ? "VERIFIKASI PEMBAYARAN" : "TAGIHAN AKTIF"}</span>
              <h2 id="payment-dialog-title">{selectedGroup.project?.customer_name ?? "Konsumen"}</h2>
              <p>{selectedGroup.project?.project_code ?? selectedGroup.rows[0]?.invoice_number ?? "Proyek"} · {selectedGroup.project?.service_name_snapshot ?? "Jasa Desain"}</p>
            </div>
            <button type="button" className={styles.dialogClose} aria-label="Tutup detail pembayaran" disabled={busy} onClick={closeGroup}><X size={18}/></button>
          </header>
          <div className={styles.dialogContent}>
            {selectedAmounts && <div className={styles.dialogTotals}>
              <div><small>Total proyek</small><strong>{formatIDR(selectedAmounts.total)}</strong></div>
              <div><small>Sudah dibayar</small><strong>{formatIDR(selectedAmounts.paid)}</strong></div>
              <div><small>Sisa</small><strong className={selectedAmounts.remaining === 0 ? styles.settled : ""}>{formatIDR(selectedAmounts.remaining)}</strong></div>
            </div>}
            <div className={styles.dialogSectionHeading}>
              <strong>{selected.tab === "history" ? "Rincian transaksi" : selected.tab === "verification" ? "Bukti pembayaran" : "Rincian tagihan"}</strong>
              <span>{selectedGroup.rows.length + (selectedGroup.toInvoice ? 1 : 0)} {selected.tab === "history" ? "transaksi" : "tagihan"}</span>
            </div>

            {selected.tab === "active" && selectedGroup.toInvoice && (
              <section className={styles.invoiceItem}>
                <div className={styles.invoiceTop}>
                  <div><strong>Invoice pelunasan belum diterbitkan</strong><small>Desain sudah disetujui · Sisa tagihan siap ditagihkan</small></div>
                  <div className={styles.invoiceAmountBlock}><b>{formatIDR(Math.max(Number(selectedGroup.toInvoice.total_amount) - Number(selectedGroup.toInvoice.amount_paid), 0))}</b><span className={`${projectStyles.status} ${projectStyles.statusAttention}`}>Perlu diterbitkan</span></div>
                </div>
                <button type="button" className={styles.issueButton} disabled={busy} onClick={() => issueInvoice(selectedGroup.toInvoice!.id)}>{busy ? <LoaderCircle size={14} className="animate-spin"/> : <Wallet size={14}/>} Terbitkan invoice pelunasan</button>
                {messages[`issue:${selectedGroup.toInvoice.id}`] && <p className={styles.errorMessage} role="alert">{messages[`issue:${selectedGroup.toInvoice.id}`]}</p>}
              </section>
            )}

            {selectedGroup.rows.map((row) => (
              <section className={styles.invoiceItem} key={row.id}>
                <div className={styles.invoiceTop}>
                  <div>
                    <strong>{invoiceLabel(row.invoice_type)}</strong>
                    <small>{row.invoice_number} · {selected.tab === "active" ? `Jatuh tempo ${formatDate(row.due_date)}` : `Metode: ${row.payment_method || "Tidak tercatat"}`}</small>
                  </div>
                  <div className={styles.invoiceAmountBlock}><b>{formatIDR(row.amount)}</b>
                    <span className={`${projectStyles.status} ${selected.tab === "history" ? projectStyles.statusSuccess : row.status === "rejected" ? styles.statusRejected : projectStyles.statusAttention}`}>
                      {selected.tab === "history" ? "Terverifikasi" : selected.tab === "verification" ? "Menunggu verifikasi" : row.status === "rejected" ? "Bukti ditolak" : "Menunggu pembayaran"}
                    </span>
                  </div>
                </div>
                {selected.tab === "history" && <div className={styles.historyMeta}>{formatDate(row.verified_at ?? row.created_at)}</div>}
                {selected.tab !== "verification" && row.payment_reference && <p className={styles.historyNote}>Catatan admin: {row.payment_reference}</p>}
                {selected.tab === "active" && row.status === "rejected" && <p className={styles.activeHint}>Klien dapat mengirim ulang bukti pembayaran melalui portal.</p>}
                {selected.tab !== "active" && (row.proofUrl
                  ? <a href={row.proofUrl} target="_blank" rel="noopener noreferrer" className={styles.proof}>Lihat bukti pembayaran <ExternalLink size={14}/></a>
                  : selected.tab === "verification" ? <p className={styles.noProof}>File bukti tidak tersedia.</p> : null)}
                {selected.tab === "verification" && <form className={styles.actions} onSubmit={(event) => decide(event, row.id, "approve")}>
                  <input name="note" maxLength={300} placeholder="Catatan verifikasi (opsional)" aria-label="Catatan verifikasi"/>
                  <button disabled={busy} type="submit">{busy ? <LoaderCircle size={14} className="animate-spin"/> : <CheckCircle2 size={14}/>} Verifikasi</button>
                  <button disabled={busy} type="button" className={styles.reject} onClick={(event) => { const form = event.currentTarget.form; if (form) runDecision(new FormData(form), row.id, "reject"); }}><XCircle size={14}/> Tolak</button>
                </form>}
                {messages[row.id] && <p className={styles.errorMessage} role="alert">{messages[row.id]}</p>}
              </section>
            ))}
          </div>
          <footer className={styles.dialogFooter}>
            <button type="button" className={projectStyles.detailButton} disabled={busy} onClick={closeGroup}>Tutup detail</button>
          </footer>
        </dialog>
      )}
    </div>
  );
}
