"use client";

import { useState } from "react";
import Image from "next/image";
import { CalendarDays, CheckCircle2, Clock3, Download, FileText, FolderOpen, LogOut, MessageSquare, RefreshCw, ShieldCheck, Copy } from "lucide-react";
import { formatIDR } from "../catalog-data";
import styles from "./project-portal.module.css";
import PaymentProofForm from "./payment-proof-form";
import RevisionRequestForm from "./revision-request-form";
import ProjectScheduleCalendar from "./project-schedule-calendar";
import ApproveDesignButton from "./approve-design-button";

type Project = {
  id: string; project_code: string; customer_name: string; service_name_snapshot: string; package_name_snapshot: string;
  pricing_mode: string; output_summary_snapshot: string; estimated_days_snapshot: number; free_revision_count: number; additional_revision_fee: number;
  total_amount: number; dp_percentage: number; dp_amount: number; final_amount: number; amount_paid: number;
  status: string; progress_percent: number; start_date: string | null; target_completion_date: string | null; created_at: string;
};
type Invoice = { id: string; invoice_number: string; invoice_type: string; description: string; amount: number; status: string; due_date: string | null; created_at: string; verified_at: string | null; payment_reference: string | null };
type Event = { id: string; event_type: string; title: string; description: string; event_date: string };
type Revision = { id: string; revision_number: number; description: string; additional_fee: number; status: string; requested_at: string; completed_at: string | null };
type ProjectFile = { id: string; fileCategory: string; fileName: string; fileSize: number; createdAt: string; url: string | null };
type PaymentMethod = { id: string; name: string; bank_name: string | null; account_name: string | null; account_number: string | null; qr_image_path: string | null; instructions: string | null };

const statusLabels: Record<string, string> = {
  waiting_dp_payment: "Menunggu pembayaran DP", scheduled: "Terjadwal", in_progress: "Dalam pengerjaan",
  waiting_customer_review: "Menunggu pemeriksaan konsumen", revision: "Dalam revisi",
  waiting_final_payment: "Menunggu pelunasan", waiting_final_delivery: "Menunggu pengiriman file final", completed: "Selesai", cancelled: "Dibatalkan", on_hold: "Ditunda",
};
const invoiceStatus: Record<string, string> = { unpaid: "Belum dibayar", proof_submitted: "Menunggu verifikasi", paid: "Lunas", rejected: "Bukti ditolak", void: "Dibatalkan" };
const revisionStatus: Record<string, string> = { submitted: "Dikirim", reviewed: "Ditinjau", in_progress: "Dikerjakan", completed: "Selesai", rejected: "Ditolak" };
const dateText = (value: string | null) => value ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(new Date(`${value.slice(0, 10)}T00:00:00`)) : "Belum ditentukan";

export default function ProjectPortal({ project, invoices, events, revisions, files, designerName, paymentMethods }: { project: Project; invoices: Invoice[]; events: Event[]; revisions: Revision[]; files: ProjectFile[]; designerName: string | null; paymentMethods: PaymentMethod[] }) {
  const [loggingOut, setLoggingOut] = useState(false);
  const completedRevisions = revisions.filter((item) => item.status !== "rejected").length;
  const activeRevision = revisions.some((item) => ["submitted", "reviewed", "in_progress"].includes(item.status));
  const finalInvoice = invoices.find((item) => item.invoice_type === "final");
  const dpInvoice = invoices.find((item) => item.invoice_type === "dp");
  const dpPaid = dpInvoice?.status === "paid";
  const dpProofPending = dpInvoice?.status === "proof_submitted";
  const dpRejected = dpInvoice?.status === "rejected";
  const invoicesAwaitingPayment = invoices.filter((item) => ["unpaid", "rejected"].includes(item.status));
  const proofPendingInvoice = invoices.find((item) => item.status === "proof_submitted");
  const nextInvoiceToPay = invoicesAwaitingPayment[0] ?? null;
  const showPaymentMethods = invoicesAwaitingPayment.length > 0;
  const paymentStage = !dpPaid
    ? dpProofPending ? "proof" : dpRejected ? "rejected" : "dp"
    : proofPendingInvoice ? "proof"
    : nextInvoiceToPay ? "balance"
    : "verified";
  const paymentStageTitle = paymentStage === "dp" ? "Selesaikan pembayaran DP"
    : paymentStage === "proof" ? "Bukti pembayaran sedang diperiksa"
    : paymentStage === "rejected" ? "Bukti pembayaran perlu dikirim ulang"
    : paymentStage === "balance" ? nextInvoiceToPay?.invoice_type === "final" ? "Selesaikan pelunasan proyek" : "Selesaikan tagihan berikutnya"
    : project.status === "waiting_final_delivery" ? "Pelunasan sudah terverifikasi" : "DP sudah terverifikasi";
  const paymentStageDescription = paymentStage === "dp"
    ? `Bayar uang muka ${formatIDR(dpInvoice?.amount ?? project.dp_amount)} melalui metode pembayaran di bawah. Kode proyek tetap aktif dan pengerjaan dimulai setelah pembayaran diverifikasi.`
    : paymentStage === "proof"
      ? `Bukti pembayaran ${proofPendingInvoice?.invoice_type.toUpperCase() ?? "invoice"} sudah diterima. Pengerjaan atau penyerahan berikutnya menunggu verifikasi admin.`
      : paymentStage === "rejected"
        ? "Bukti pembayaran sebelumnya belum dapat diterima. Periksa catatan pada invoice, lalu unggah bukti yang benar."
        : paymentStage === "balance"
          ? `Silakan bayar ${formatIDR(nextInvoiceToPay?.amount ?? 0)} sesuai invoice yang tersedia. Bukti pembayaran akan diperiksa admin sebelum tahap berikutnya dibuka.`
          : project.status === "waiting_final_delivery"
            ? "Pelunasan telah disetujui admin. Admin akan mengirim file final melalui WhatsApp."
            : "Pembayaran DP telah disetujui admin. Desainer dapat melanjutkan pengerjaan sesuai jadwal proyek.";
  const progress = Math.max(0, Math.min(100, project.progress_percent));

  async function logout() {
    setLoggingOut(true);
    await fetch("/api/jasa-desain/logout", { method: "POST" });
    window.location.assign("/jasa-desain/lacak");
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div><span className={styles.kicker}>PORTAL PROYEK PRIVAT</span><h1>Halo, {project.customer_name}</h1><p>Semua informasi pesanan desainmu dalam satu tempat.</p></div>
        <button type="button" className={styles.logout} onClick={logout} disabled={loggingOut}><LogOut size={15} /> {loggingOut ? "Keluar..." : "Keluar"}</button>
      </header>

      <section className={styles.projectHero}>
        <div className={styles.projectIdentity}><span className={styles.projectCode}>{project.project_code}</span><h2>{project.service_name_snapshot}</h2><p>{project.package_name_snapshot} · {project.output_summary_snapshot}</p></div>
        <span className={styles.statusBadge}>{statusLabels[project.status] ?? project.status}</span>
        <div className={styles.progressBlock}><div><span>Progres proyek</span><strong>{progress}%</strong></div><div className={styles.progressTrack}><i style={{ width: `${progress}%` }} /></div></div>
      </section>

      <section className={`${styles.paymentState} ${paymentStage === "verified" ? styles.paymentStatePaid : paymentStage === "proof" ? styles.paymentStatePending : paymentStage === "rejected" ? styles.paymentStateRejected : styles.paymentStateDue}`}>
        <span className={styles.paymentStateIcon}>{paymentStage === "verified" ? <CheckCircle2 size={18} /> : paymentStage === "proof" ? <Clock3 size={18} /> : <FileText size={18} />}</span>
        <div>
          <strong>{dpInvoice ? paymentStageTitle : "Portal proyek sudah aktif"}</strong>
          <p>{dpInvoice ? paymentStageDescription : "Kamu sudah dapat melihat informasi proyek. Invoice pembayaran akan muncul setelah diterbitkan admin."}</p>
        </div>
      </section>

      <div className={styles.stats}>
        <article><CalendarDays size={18} /><span>Mulai pengerjaan</span><strong>{dateText(project.start_date)}</strong></article>
        <article><Clock3 size={18} /><span>Target selesai</span><strong>{dateText(project.target_completion_date)}</strong></article>
        <article><RefreshCw size={18} /><span>Revisi terpakai</span><strong>{completedRevisions} / {project.free_revision_count}</strong></article>
        <article><ShieldCheck size={18} /><span>Desainer</span><strong>{designerName ?? "Menunggu penugasan"}</strong></article>
      </div>

      <div className={styles.contentGrid}>
        <section className={styles.panel}>
          <div className={styles.panelHead}><div><span className={styles.kicker}>JADWAL PROYEK</span><h3>Perjalanan pesanan</h3></div><CalendarDays size={19} /></div>
          <ProjectScheduleCalendar startDate={project.start_date} targetDate={project.target_completion_date} events={events} />
          <div className={styles.timeline}>
            {events.length ? events.map((event) => (
              <div className={styles.timelineItem} key={event.id}><span className={styles.timelineDot} /><div><strong>{event.title}</strong><p>{event.description}</p><small>{new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(event.event_date))}</small></div></div>
            )) : <div className={styles.empty}>Jadwal proyek akan diperbarui oleh admin setelah penugasan dan konfirmasi pengerjaan.</div>}
          </div>
          <div className={styles.dateRange}><span>Mulai: <b>{dateText(project.start_date)}</b></span><span>Target: <b>{dateText(project.target_completion_date)}</b></span></div>
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHead}><div><span className={styles.kicker}>INVOICE & PEMBAYARAN</span><h3>Ringkasan tagihan</h3></div><FileText size={19} /></div>
          <div className={styles.moneySummary}>
            <span>Total proyek</span><strong>{formatIDR(project.total_amount)}</strong>
            <div><span>DP {project.dp_percentage}%</span><b>{formatIDR(project.dp_amount)}</b></div>
            <div><span>Sudah dibayar</span><b>{formatIDR(project.amount_paid)}</b></div>
            <div><span>Sisa pelunasan</span><b>{formatIDR(Math.max(project.total_amount - project.amount_paid, 0))}</b></div>
            {project.amount_paid >= project.total_amount
              ? <p className={styles.paymentComplete}>Seluruh tagihan proyek telah lunas.</p>
              : project.amount_paid > 0 && !finalInvoice
                ? <p className={styles.balanceNotice}>Sisa {formatIDR(Math.max(project.total_amount - project.amount_paid, 0))} wajib dilunasi setelah preview disetujui dan invoice pelunasan diterbitkan admin.</p>
                : null}
          </div>
          {showPaymentMethods && paymentMethods.length > 0 && <div className={styles.paymentMethods}>
            <h4>Metode pembayaran resmi</h4>
            <p>Pilih salah satu rekening atau QRIS berikut. Transfer sesuai nominal invoice yang belum dibayar.</p>
            {paymentMethods.map((method) => <article key={method.id} className={styles.paymentMethod}>
              <div className={styles.paymentMethodInfo}>
                <strong>{method.name}</strong>
                {method.bank_name && <span>{method.bank_name}</span>}
                {method.account_name && <span>Atas nama: {method.account_name}</span>}
                {method.account_number && <div className={styles.accountNumber}><b>{method.account_number}</b><button type="button" onClick={() => void navigator.clipboard.writeText(method.account_number!)} aria-label={`Salin nomor rekening ${method.name}`}><Copy size={13}/></button></div>}
                {method.instructions && <small>{method.instructions}</small>}
              </div>
              {method.qr_image_path && <Image src={method.qr_image_path} alt={`QR pembayaran ${method.name}`} width={180} height={180} unoptimized className={styles.qrImage}/>}
            </article>)}
          </div>}
          {showPaymentMethods && paymentMethods.length === 0 && <p className={styles.paymentWarning}>Metode pembayaran belum tersedia. Jangan melakukan transfer sebelum rekening atau QRIS resmi ditampilkan. Hubungi admin Kiki Kreator.</p>}
          <div className={styles.invoiceList}>
            {invoices.length ? invoices.map((invoice) => (
              <div className={styles.invoiceGroup} key={invoice.id}>
                <div className={styles.invoiceRow}><span className={styles.invoiceIcon}><FileText size={16} /></span><div><strong>{invoice.invoice_number}</strong><small>{invoice.invoice_type.toUpperCase()} · {invoiceStatus[invoice.status] ?? invoice.status}{invoice.due_date ? ` · Jatuh tempo ${dateText(invoice.due_date)}` : ""}</small></div><b>{formatIDR(invoice.amount)}</b></div>
                <a className={styles.invoiceDownload} href={`/jasa-desain/proyek/invoice/${invoice.id}`}><FileText size={13} /> Lihat invoice</a>
                {invoice.status === "unpaid" || invoice.status === "rejected" ? <PaymentProofForm invoiceId={invoice.id} paymentMethodId={paymentMethods[0]?.id ?? ""} /> : null}
                {invoice.status === "proof_submitted" && <p className={styles.invoicePending}>Bukti pembayaran sudah diterima dan sedang menunggu verifikasi admin. Kamu tidak perlu mengunggah ulang.</p>}
                {invoice.status === "paid" && <p className={styles.invoicePaid}><CheckCircle2 size={13}/> Pembayaran telah diverifikasi admin.</p>}
                {invoice.status === "rejected" && invoice.payment_reference && <p className={styles.invoiceRejected}>Catatan admin: {invoice.payment_reference}</p>}
                {invoice.status === "void" && <p className={styles.invoiceNote}>Invoice ini sudah dibatalkan. Hubungi admin jika membutuhkan tagihan pengganti.</p>}
              </div>
            )) : <div className={styles.empty}>Invoice belum tersedia.</div>}
          </div>
          <p className={styles.invoiceNote}>Pembayaran dan bukti transfer diverifikasi oleh admin. Status invoice akan diperbarui setelah verifikasi.</p>
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHead}><div><span className={styles.kicker}>REVISI DESAIN</span><h3>Riwayat revisi</h3></div><MessageSquare size={19} /></div>
          {revisions.length ? <div className={styles.revisionList}>{revisions.map((revision) => <div className={styles.revisionRow} key={revision.id}><div><strong>Revisi #{revision.revision_number}</strong><p>{revision.description}</p><small>{revisionStatus[revision.status] ?? revision.status}</small></div>{revision.additional_fee > 0 && <b>{formatIDR(revision.additional_fee)}</b>}</div>)}</div> : <div className={styles.empty}>Belum ada pengajuan revisi.</div>}
          <div className={styles.revisionQuota}><RefreshCw size={15} /><span>Kuota revisi gratis sesuai paket: <b>{project.free_revision_count} kali</b>. {project.additional_revision_fee > 0 ? <>Setelah kuota habis, biaya tambahan <b>{formatIDR(project.additional_revision_fee)} per revisi</b>.</> : "Biaya revisi tambahan belum ditetapkan."}</span></div>
          {["waiting_customer_review", "revision"].includes(project.status) && !activeRevision && <RevisionRequestForm />}
          {activeRevision && <p className={styles.invoiceNote}>Pengajuan revisi sebelumnya sedang diproses. Formulir revisi berikutnya akan dibuka setelah preview terbaru tersedia.</p>}
          {project.status === "waiting_customer_review" && <ApproveDesignButton />}
          {!(["waiting_customer_review", "revision"].includes(project.status)) && <p className={styles.invoiceNote}>Form revisi akan tersedia ketika tim mengirimkan preview untuk diperiksa.</p>}
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHead}><div><span className={styles.kicker}>FILE DESAIN</span><h3>Dokumen proyek</h3></div><FolderOpen size={19} /></div>
          {files.length ? <div className={styles.fileList}>{files.map((file) => <div className={styles.fileRow} key={file.id}><span className={styles.invoiceIcon}><Download size={16}/></span><div><strong>{file.fileName}</strong><small>{file.fileCategory === "preview" ? "Preview desain" : "File final"} · {(file.fileSize / (1024 * 1024)).toFixed(2)} MB</small></div>{file.url ? <a href={file.url} target="_blank" rel="noreferrer">Buka file</a> : <small>File tidak tersedia</small>}</div>)}</div> : <div className={styles.empty}><Download size={22} /><strong>Belum ada file yang dibagikan</strong><span>Preview dan file final akan muncul di bagian ini setelah diunggah tim desain.</span></div>}
        </section>
      </div>

      <footer className={styles.footer}><CheckCircle2 size={15} /> Portal ini bersifat privat. Jangan bagikan kode proyek atau nomor WhatsApp kepada pihak lain.</footer>
    </div>
  );
}
