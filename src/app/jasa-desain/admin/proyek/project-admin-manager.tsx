"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  LoaderCircle,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { FinalBillingForm, FinalInvoiceDetails } from "./final-billing-form";
import type { FinalBillingFields } from "@/lib/jasa-desain/final-billing";
import { confirmClientAccAndIssueFinal, confirmProjectFinalDelivery, setProjectPublicCalendarVisibility } from "./actions";
import { formatIDR } from "../../catalog-data";
import { useDesignFeedback } from "../../ui/design-feedback-provider";
import styles from "./project-admin-manager.module.css";

type Revision = {
  id: string;
  revision_number: number;
  description: string;
  additional_fee: number;
  status: string;
  requested_at: string;
};

type Row = FinalBillingFields & {
  initial_paid: boolean;
  legacy_open_amount: number;
  legacy_proof_pending: boolean;
  id: string;
  project_code: string;
  customer_name: string;
  service_name_snapshot: string;
  package_name_snapshot: string;
  total_amount: number;
  base_service_amount: number | null;
  amount_paid: number;
  status: string;
  progress_percent: number;
  start_date: string | null;
  target_completion_date: string | null;
  completed_at: string | null;
  public_calendar_opt_in: boolean;
  designer_name: string | null;
  final_invoice_id: string | null;
  final_invoice_number: string | null;
  final_invoice_amount: number | null;
  final_invoice_status: string | null;
  revisions: Revision[];
};

type Tab = "active" | "completed";

const labels: Record<string, string> = {
  waiting_dp_payment: "Menunggu pembayaran awal",
  scheduled: "Terjadwal",
  in_progress: "Dikerjakan",
  waiting_customer_review: "Menunggu ACC via WhatsApp",
  revision: "Dalam revisi",
  waiting_final_payment: "Menunggu pelunasan",
  waiting_final_delivery: "Menunggu konfirmasi admin",
  completed: "Selesai",
  on_hold: "Ditunda",
};

const revisionLabels: Record<string, string> = {
  awaiting_payment_approval: "Menunggu persetujuan biaya",
  submitted: "Baru diajukan",
  reviewed: "Ditinjau",
  in_progress: "Sedang dikerjakan",
  completed: "Selesai",
  rejected: "Dibatalkan/ditolak",
};

function displayProgress(row: Row) {
  return ["waiting_final_payment", "waiting_final_delivery", "completed"].includes(row.status)
    ? 100
    : Math.max(0, Math.min(100, Number(row.progress_percent) || 0));
}

function dateLabel(value: string | null) {
  if (!value) return "Belum ditentukan";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(date);
}

function statusTone(status: string) {
  if (["waiting_dp_payment", "waiting_customer_review", "waiting_final_payment", "waiting_final_delivery", "revision"].includes(status)) return styles.statusAttention;
  if (["completed"].includes(status)) return styles.statusSuccess;
  return styles.statusNeutral;
}

export default function ProjectAdminManager({ rows }: { rows: Row[] }) {
  const [tab, setTab] = useState<Tab>("active");
  const [selected, setSelected] = useState<Row | null>(null);
  const [busy, startTransition] = useTransition();
  const router = useRouter();
  const { confirm, notify } = useDesignFeedback();

  useEffect(() => {
    if (selected) return;
    const timer = window.setInterval(() => router.refresh(), 30000);
    return () => window.clearInterval(timer);
  }, [router, selected]);

  const activeRows = useMemo(() => rows.filter((row) => row.status !== "completed"), [rows]);
  const completedRows = useMemo(() => rows.filter((row) => row.status === "completed"), [rows]);
  const visibleRows = tab === "active" ? activeRows : completedRows;

  function confirmFinalDelivery(row: Row) {
    if (busy) return;
    startTransition(async () => {
      const result = await confirmProjectFinalDelivery(row.id);
      notify({
        tone: result.success ? "success" : "error",
        title: result.success ? "Proyek berhasil diselesaikan" : "Konfirmasi belum berhasil",
        message: result.message,
      });
      if (result.success) {
        setSelected(null);
        router.refresh();
      }
    });
  }

  function issueFinal(row: Row, fee: number, note: string) {
    if (busy) return;
    startTransition(async () => {
      try {
        const result = await confirmClientAccAndIssueFinal(row.id, fee, note);
        notify({ tone: result.success ? "success" : "error", title: result.success ? "ACC dicatat" : "Tagihan belum berhasil", message: result.message });
        if (result.success) { setSelected(null); router.refresh(); }
      } catch {
        notify({ tone: "error", title: "Konfirmasi belum dapat dipastikan", message: "Muat ulang halaman sebelum mencoba lagi untuk memeriksa apakah tagihan sudah diterbitkan." });
      }
    });
  }

  async function togglePublic(row: Row) {
    if (busy) return;
    const next = !row.public_calendar_opt_in;
    const accepted = await confirm({
      title: next ? "Tampilkan proyek pada kalender umum?" : "Sembunyikan proyek dari kalender umum?",
      message: next
        ? "Pastikan pelanggan telah menyetujui publikasi nama klien, jenis desain, dan nama desainer. Informasi kontak, kode proyek, serta invoice tidak akan ditampilkan."
        : "Nama klien, jenis desain, dan nama desainer untuk proyek ini tidak akan ditampilkan lagi pada kalender umum.",
      confirmLabel: next ? "Ya, tampilkan proyek" : "Sembunyikan proyek",
      cancelLabel: "Batal",
      tone: next ? "primary" : "warning",
    });
    if (!accepted) return;

    startTransition(async () => {
      const result = await setProjectPublicCalendarVisibility(row.id, next);
      notify({
        tone: result.success ? "success" : "error",
        title: result.success ? "Pengaturan kalender diperbarui" : "Pengaturan kalender gagal",
        message: result.message,
      });
      if (result.success) {
        setSelected((current) => current?.id === row.id ? { ...current, public_calendar_opt_in: next } : current);
        router.refresh();
      }
    });
  }

  return (
    <section className={styles.manager}>
      <div className={styles.tabs} role="tablist" aria-label="Status proyek">
        <button type="button" role="tab" aria-selected={tab === "active"} className={tab === "active" ? styles.tabActive : ""} onClick={() => setTab("active")}>
          Proyek aktif <span>{activeRows.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "completed"} className={tab === "completed" ? styles.tabActive : ""} onClick={() => setTab("completed")}>
          Selesai <span>{completedRows.length}</span>
        </button>
      </div>

      {!visibleRows.length ? (
        <div className={styles.empty}>
          <CheckCircle2 size={28} />
          <strong>{tab === "active" ? "Belum ada proyek aktif" : "Belum ada proyek selesai"}</strong>
          <span>{tab === "active" ? "Proyek yang sudah dikonfirmasi dan masih berjalan akan tampil di sini." : "Proyek akan berpindah ke tab ini setelah admin mengonfirmasi pengiriman file final melalui WhatsApp."}</span>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th>Klien / proyek</th><th>Jenis desain</th><th>Desainer</th><th>Status</th><th>Progres</th><th /></tr></thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr key={row.id} onClick={() => setSelected(row)}>
                  <td><button type="button" className={styles.projectButton} onClick={() => setSelected(row)}><strong>{row.customer_name}</strong><small>{row.project_code}</small></button></td>
                  <td><span className={styles.serviceCell}>{row.service_name_snapshot}</span><small className={styles.packageCell}>{row.package_name_snapshot}</small></td>
                  <td><span className={styles.designerCell}>{row.designer_name || "Belum ditetapkan"}</span></td>
                  <td><span className={`${styles.status} ${statusTone(row.status)}`}>{labels[row.status] ?? row.status.replaceAll("_", " ")}</span></td>
                  <td><div className={styles.progressCell}><strong>{displayProgress(row)}%</strong><i><em style={{ width: `${displayProgress(row)}%` }} /></i></div></td>
                  <td><button type="button" className={styles.detailButton} onClick={(event) => { event.stopPropagation(); setSelected(row); }}><Eye size={14} /> Detail</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className={styles.backdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setSelected(null); }}>
          <section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="project-detail-title">
            <header className={styles.modalHeader}>
              <div><span className={styles.kicker}>DETAIL PROYEK</span><h2 id="project-detail-title">{selected.customer_name}</h2><p>{selected.project_code} · {selected.service_name_snapshot}</p></div>
              <button type="button" className={styles.close} onClick={() => setSelected(null)} disabled={busy} aria-label="Tutup detail"><X size={19} /></button>
            </header>
            <div className={styles.modalBody}>
              <div className={styles.summaryGrid}>
                <div><small>Jenis desain</small><strong>{selected.service_name_snapshot}</strong></div>
                <div><small>Paket</small><strong>{selected.package_name_snapshot}</strong></div>
                <div><small>Desainer</small><strong>{selected.designer_name || "Belum ditetapkan"}</strong></div>
                <div><small>Status pekerjaan</small><strong>{labels[selected.status] ?? selected.status.replaceAll("_", " ")}</strong></div>
                <div><small>Harga paket</small><strong>{formatIDR(selected.base_service_amount ?? selected.total_amount)}</strong></div>
                <div><small>Biaya tambahan</small><strong>{formatIDR(Math.max(0, Number(selected.total_amount)-Number(selected.base_service_amount ?? selected.total_amount)))}</strong></div>
                <div><small>Total proyek</small><strong>{formatIDR(selected.total_amount)}</strong></div>
                <div><small>Sudah dibayar</small><strong>{formatIDR(selected.amount_paid)}</strong></div>
                <div><small>Tanggal mulai</small><strong>{dateLabel(selected.start_date)}</strong></div>
                <div><small>Target selesai</small><strong>{dateLabel(selected.target_completion_date)}</strong></div>
                {selected.completed_at && <div><small>Tanggal selesai</small><strong>{dateLabel(selected.completed_at)}</strong></div>}
              </div>

              <section className={styles.progressPanel}>
                <div><span>Progres pekerjaan</span><strong>{displayProgress(selected)}%</strong></div>
                <i><em style={{ width: `${displayProgress(selected)}%` }} /></i>
                {selected.status === "waiting_final_payment" && <small>Desain telah disetujui klien. Menunggu pelunasan.</small>}
                {selected.status === "waiting_final_payment" && <small>{selected.final_invoice_id ? `Invoice ${selected.final_invoice_number} · ${formatIDR(selected.final_invoice_amount ?? 0)} · ${selected.final_invoice_status === "proof_submitted" ? "Menunggu verifikasi" : selected.final_invoice_status === "rejected" ? "Bukti ditolak" : selected.final_invoice_status === "paid" ? "Lunas" : "Menunggu pembayaran klien"}` : "Konfirmasi ACC dan tagihan akhir pada bagian di bawah ini."}</small>}
                {selected.status === "waiting_final_delivery" && <small>Pembayaran sudah lunas. Menunggu admin mengonfirmasi pengiriman file final melalui WhatsApp.</small>}
                {selected.status === "completed" && <small>Admin telah mengonfirmasi pengiriman file final melalui WhatsApp.</small>}
              </section>

              {selected.initial_paid && !["completed", "cancelled"].includes(selected.status) && !selected.final_invoice_id && !selected.final_acc_confirmed_at && <FinalBillingForm key={selected.id} project={selected} busy={busy} onSubmit={(fee, note) => issueFinal(selected, fee, note)} />}
              {selected.final_invoice_id && <FinalInvoiceDetails amount={selected.final_invoice_amount ?? 0} fee={selected.final_revision_fee} legacy={selected.final_legacy_balance} note={selected.final_revision_note} />}
              {!selected.final_invoice_id && selected.final_revision_note && <p className="text-xs">Catatan ACC: {selected.final_revision_note}</p>}
              <section className={styles.calendarPanel}>
                <div><strong>Kalender publik</strong><p>Publikasi nama klien, jenis layanan, dan desainer mengikuti persetujuan klien.</p></div>
                <button type="button" disabled={busy} onClick={() => void togglePublic(selected)} className={selected.public_calendar_opt_in ? styles.visibilityOn : styles.visibilityOff}>
                  {busy ? <LoaderCircle size={14} className={styles.spin} /> : selected.public_calendar_opt_in ? <EyeOff size={14} /> : <Eye size={14} />}
                  {selected.public_calendar_opt_in ? "Sembunyikan" : "Tampilkan publik"}
                </button>
              </section>

              {selected.revisions.length > 0 && <section className={styles.revisions}>
                <h3>Riwayat revisi lama ({selected.revisions.length})</h3>
                {selected.revisions.map((revision) => <article key={revision.id}>
                  <div><strong>Revisi #{revision.revision_number}</strong><span>{revisionLabels[revision.status] ?? revision.status.replaceAll("_", " ")}</span></div>
                  <p>{revision.description}</p>
                  <small>{dateLabel(revision.requested_at)}{revision.additional_fee > 0 ? ` · Biaya tambahan ${formatIDR(revision.additional_fee)}` : ""}</small>
                </article>)}
              </section>}
            </div>
            <footer className={styles.modalFooter}>
              <span>{selected.status === "completed" ? "Proyek sudah selesai." : selected.status === "waiting_final_delivery" ? "Klik konfirmasi setelah file final benar-benar dikirim melalui WhatsApp." : "Status mengikuti pembaruan terakhir dari desainer dan portal klien."}</span>
              <div>
                {selected.status === "waiting_final_delivery" && Number(selected.amount_paid) === Number(selected.total_amount) && (
                  <button
                    type="button"
                    className={styles.confirmDeliveryButton}
                    onClick={() => confirmFinalDelivery(selected)}
                    disabled={busy}
                  >
                    {busy ? <LoaderCircle size={14} className={styles.spin} /> : <CheckCircle2 size={14} />}
                    {busy ? "Menyimpan..." : "Konfirmasi file final sudah dikirim via WA (Selesai)"}
                  </button>
                )}
                <button type="button" className={styles.closeFooter} onClick={() => setSelected(null)} disabled={busy}>Tutup</button>
              </div>
            </footer>
          </section>
        </div>
      )}
    </section>
  );
}
