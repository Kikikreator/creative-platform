"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight, CheckCircle2, Clock3, Copy, Download,
  ExternalLink, FileText, Info, MessageCircle, Wallet, XCircle,
} from "lucide-react";
import { formatIDR } from "../catalog-data";
import type {
  ProjectPortalEvent, ProjectPortalInvoice, ProjectPortalPaymentMethod,
} from "@/lib/jasa-desain/project-portal-data";
import { useProjectPortal } from "./project-portal-shell";
import PaymentProofForm from "./payment-proof-form";
import RevisionRequestForm from "./revision-request-form";
import ProjectScheduleCalendar from "./project-schedule-calendar";
import ApproveDesignButton from "./approve-design-button";
import ApproveRevisionFeeButton from "./approve-revision-fee-button";
import CancelRevisionButton from "./cancel-revision-button";
import { getRevisionQuota, getRevisionInvoice, isActiveRevision, canCancelRevision, getBillingSummary, safeReferenceLinks } from "@/lib/jasa-desain/revision-billing";
import styles from "./project-portal-section.module.css";

export type PortalSection = "overview" | "payment" | "schedule" | "design" | "revision" | "files";

const projectStatus: Record<string, string> = {
  waiting_dp_payment: "Menunggu pembayaran DP", scheduled: "Terjadwal", in_progress: "Dalam pengerjaan",
  waiting_customer_review: "Menunggu pemeriksaan klien", revision: "Dalam revisi",
  waiting_final_payment: "Menunggu pelunasan", waiting_final_delivery: "Menunggu pengiriman file final",
  completed: "Selesai", cancelled: "Dibatalkan", on_hold: "Ditunda",
};
const invoiceStatus: Record<string, string> = {
  unpaid: "Belum dibayar", proof_submitted: "Menunggu verifikasi", paid: "Lunas",
  rejected: "Bukti ditolak", void: "Dibatalkan",
};
const revisionStatus: Record<string, string> = {
  awaiting_payment_approval: "Menunggu persetujuan biaya", submitted: "Dikirim", reviewed: "Ditinjau", in_progress: "Dikerjakan",
  completed: "Selesai", rejected: "Dibatalkan/ditolak",
};
const pageTitles: Record<PortalSection, string> = {
  overview: "Ringkasan proyek", payment: "Pembayaran", schedule: "Jadwal & progres",
  design: "Desain & revisi", revision: "Revisi desain", files: "File desain",
};

function dateText(value: string | null) {
  if (!value) return "Belum ditentukan";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return "—";
  // Date-only values are formatted in UTC so server and browser render the same day.
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function dateTimeText(value: string | null) {
  if (!value) return "Menunggu";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  // The portal uses Jakarta time explicitly to avoid SSR/client timezone differences.
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
}


function statusTone(status: string) {
  if (["paid", "completed", "scheduled", "in_progress"].includes(status)) return styles.statusSuccess;
  if (["proof_submitted", "waiting_dp_payment", "waiting_final_payment", "waiting_final_delivery", "waiting_customer_review", "revision", "submitted", "reviewed", "awaiting_payment_approval"].includes(status)) return styles.statusPending;
  if (["rejected", "cancelled", "on_hold"].includes(status)) return styles.statusDanger;
  return styles.statusNeutral;
}

function PageHeading({ section }: { section: PortalSection }) {
  return <div className={styles.pageHeading}><h1>{pageTitles[section]}</h1></div>;
}

type ActivityStepState = "done" | "current" | "upcoming" | "attention";
type ActivityStep = { id: string; title: string; description: string; date: string | null; state: ActivityStepState };

function ActivityTimeline({
  project,
  events,
  invoices,
  revisions,
  designerName,
  testimonialStatus,
}: {
  project: ReturnType<typeof useProjectPortal>["project"];
  events: ProjectPortalEvent[];
  invoices: ProjectPortalInvoice[];
  revisions: ReturnType<typeof useProjectPortal>["revisions"];
  designerName: string | null;
  testimonialStatus: ReturnType<typeof useProjectPortal>["testimonialStatus"];
}) {
  const initialInvoice = [...invoices].reverse().find((invoice) => invoice.status !== "void" && ["dp", "full"].includes(invoice.invoice_type)) ?? null;
  const finalInvoice = [...invoices].reverse().find((invoice) => invoice.invoice_type === "final" && invoice.status !== "void") ?? null;
  const findEvent = (eventType: string, invoiceNumber?: string) => [...events].reverse().find((event) =>
    event.event_type === eventType && (!invoiceNumber || event.description.toLowerCase().includes(invoiceNumber.toLowerCase())),
  ) ?? null;
  const initialPaymentEvent = initialInvoice?.status === "paid"
    ? findEvent("payment_verified", initialInvoice.invoice_number)
    : null;
  const finalPaymentEvent = finalInvoice?.status === "paid"
    ? findEvent("payment_verified", finalInvoice.invoice_number)
    : null;
  const previewEvent = findEvent("preview_uploaded");
  const approvalEvent = findEvent("design_approved");
  const revisionEvent = [...events].reverse().find((event) => event.event_type === "revision_requested") ?? null;
  const progressEvent = [...events].reverse().find((event) => event.event_type === "progress_updated") ?? null;
  const activeRevision = [...revisions].reverse().find((revision) => ["awaiting_payment_approval", "submitted", "reviewed", "in_progress"].includes(revision.status)) ?? null;
  const activeRevisionInvoice = activeRevision ? getRevisionInvoice(activeRevision.id, invoices) : null;
  const finalHandoverStarted = ["waiting_final_delivery", "completed"].includes(project.status);

  const initialPaymentPaid = initialInvoice?.status === "paid";
  const hasPreview = Boolean(previewEvent) || ["waiting_customer_review", "revision", "waiting_final_payment", "waiting_final_delivery", "completed"].includes(project.status);
  const designApproved = Boolean(approvalEvent) || ["waiting_final_payment", "waiting_final_delivery", "completed"].includes(project.status);
  const finalDeliveryStageStarted = finalHandoverStarted;
  const isCompleted = project.status === "completed";

  const steps: Omit<ActivityStep, "state">[] = [
    {
      id: "initial-payment",
      title: project.payment_plan === "full" ? "Pembayaran penuh" : "Pembayaran DP",
      description: initialInvoice?.status === "paid"
        ? project.payment_plan === "full" ? "Pembayaran penuh telah diverifikasi oleh admin." : "Pembayaran DP telah diverifikasi oleh admin."
        : initialInvoice?.status === "proof_submitted"
          ? "Bukti pembayaran telah diterima dan sedang diperiksa oleh admin."
          : initialInvoice?.status === "rejected"
            ? "Bukti pembayaran perlu diperbaiki dan dikirim ulang."
            : "Menunggu pembayaran sesuai invoice yang diterbitkan admin.",
      date: initialPaymentEvent?.event_date ?? (initialInvoice?.status === "paid" ? initialInvoice.verified_at : initialInvoice?.created_at) ?? project.created_at,
    },
    {
      id: "designer-work",
      title: "Pengerjaan oleh tim desainer",
      description: designerName
        ? project.status === "scheduled"
          ? `Proyek telah masuk antrean tim desainer — ${designerName}. Pengerjaan mengikuti jadwal yang ditetapkan.`
          : `Sedang diproses oleh tim desainer — ${designerName}.`
        : "Menunggu admin menetapkan desainer untuk proyek ini.",
      date: progressEvent?.event_date ?? (project.start_date ? `${project.start_date}T00:00:00` : null),
    },
    {
      id: "preview",
      title: "Preview desain dikirim",
      description: hasPreview
        ? "Preview tersedia di menu File desain untuk diperiksa."
        : "Preview akan muncul di menu File desain setelah desainer mengunggah hasil awal.",
      date: previewEvent?.event_date ?? null,
    },
    {
      id: "review-revision",
      title: project.status === "revision" ? "Revisi desain" : "Pemeriksaan dan persetujuan desain",
      description: project.status === "revision"
        ? activeRevision ? activeRevision.additional_fee > 0 && activeRevisionInvoice?.status !== "paid" ? `Revisi #${activeRevision.revision_number} menunggu pembayaran terverifikasi.` : `Revisi #${activeRevision.revision_number} sedang diproses oleh tim desainer.` : revisionEvent?.description ?? "Tim desainer sedang menindaklanjuti catatan revisi."
        : activeRevision?.status === "awaiting_payment_approval"
          ? `Pengajuan revisi #${activeRevision.revision_number} menunggu persetujuan biaya dari kamu.`
        : designApproved
          ? "Preview telah disetujui. Proyek dapat dilanjutkan ke tahap berikutnya."
          : project.status === "waiting_customer_review"
            ? "Preview menunggu pemeriksaan kamu. Setujui desain atau ajukan revisi melalui menu Revisi desain."
            : "Setelah preview dikirim, kamu dapat memeriksa hasil dan mengajukan revisi jika diperlukan.",
      date: approvalEvent?.event_date ?? revisionEvent?.event_date ?? null,
    },
    ...(project.payment_plan === "dp" ? [{
      id: "final-payment",
      title: "Pelunasan",
      description: finalInvoice?.status === "paid"
        ? "Pelunasan telah diverifikasi oleh admin."
        : finalInvoice?.status === "proof_submitted"
          ? "Bukti pelunasan diterima dan sedang diperiksa oleh admin."
          : finalInvoice?.status === "rejected"
            ? "Bukti pelunasan perlu diperbaiki dan dikirim ulang."
            : finalInvoice
              ? "Invoice pelunasan telah diterbitkan. Silakan selesaikan sisa tagihan."
              : project.status === "waiting_final_payment"
                ? "Desain telah disetujui. Invoice pelunasan sedang disiapkan untuk dibayar."
                : "Invoice pelunasan akan tersedia setelah desain disetujui.",
      date: finalPaymentEvent?.event_date ?? (finalInvoice?.status === "paid" ? finalInvoice.verified_at : finalInvoice?.created_at) ?? null,
    }] : []),
    {
      id: "final-delivery",
      title: "Pengiriman file final",
      description: isCompleted
        ? "Admin telah mengonfirmasi file final dikirim melalui WhatsApp."
        : finalDeliveryStageStarted
          ? "Pembayaran lunas. Admin akan mengirim file final melalui WhatsApp."
          : "File final akan dikirim melalui WhatsApp setelah seluruh pembayaran terverifikasi.",
      date: findEvent("final_delivery_whatsapp_confirmed")?.event_date ?? findEvent("final_delivered")?.event_date ?? null,
    },
    {
      id: "completed",
      title: "Proyek selesai",
      description: isCompleted
        ? "Proyek selesai setelah admin mengonfirmasi pengiriman file final melalui WhatsApp."
        : "Proyek akan dinyatakan selesai setelah admin mengonfirmasi file final telah dikirim melalui WhatsApp.",
      date: project.completed_at ?? null,
    },
    {
      id: "testimonial",
      title: "Rating dan testimoni",
      description: testimonialStatus === "published"
        ? "Testimoni kamu telah disetujui dan ditampilkan di halaman publik Kiki Kreator."
        : testimonialStatus === "pending"
          ? "Testimoni telah dikirim dan sedang menunggu pemeriksaan admin."
          : testimonialStatus === "rejected"
            ? "Testimoni belum dapat diterbitkan. Hubungi admin untuk meminta peninjauan."
            : "Bagikan pengalaman kamu melalui menu Testimoni setelah proyek selesai.",
      date: findEvent("testimonial_submitted")?.event_date ?? null,
    },
  ];

  let currentIndex = 0;
  if (isCompleted) currentIndex = testimonialStatus === "published" ? steps.length : steps.length - 1;
  else if (project.status === "waiting_final_delivery") currentIndex = steps.findIndex((step) => step.id === "final-delivery");
  else if (project.status === "waiting_final_payment") currentIndex = steps.findIndex((step) => step.id === "final-payment");
  else if (["waiting_customer_review", "revision"].includes(project.status)) currentIndex = steps.findIndex((step) => step.id === "review-revision");
  else if (["scheduled", "in_progress"].includes(project.status) && initialPaymentPaid) currentIndex = 1;
  else if (initialPaymentPaid) currentIndex = 1;
  if (currentIndex < 0) currentIndex = 0;

  const hasInitialPaymentIssue = initialInvoice?.status === "rejected";
  const hasFinalPaymentIssue = finalInvoice?.status === "rejected";
  const timeline: ActivityStep[] = steps.map((step, index) => ({
    ...step,
    state: index < currentIndex || (isCompleted && testimonialStatus === "published")
      ? "done"
      : index === currentIndex
        ? ((step.id === "initial-payment" && hasInitialPaymentIssue) || (step.id === "final-payment" && hasFinalPaymentIssue) ? "attention" : "current")
        : "upcoming",
  }));

  return <div className={styles.timeline}>
    {timeline.map((step) => (
      <article className={`${styles.timelineItem} ${step.state === "current" ? styles.timelineItemCurrent : step.state === "attention" ? styles.timelineItemAttention : step.state === "upcoming" ? styles.timelineItemUpcoming : styles.timelineItemDone}`} key={step.id}>
        <span className={styles.timelineMarker}><i /></span>
        <div className={styles.timelineBody}>
          <div className={styles.timelineTop}>
            <strong>{step.title}</strong>
            {step.state === "current" && <span className={styles.currentStageLabel}>SEDANG BERJALAN</span>}
            {step.state === "attention" && <span className={styles.attentionStageLabel}>PERLU TINDAKAN</span>}
            {step.date && <time>{dateTimeText(step.date)}</time>}
          </div>
          <p>{step.description}</p>
        </div>
      </article>
    ))}
  </div>;
}

function OverviewSection() {
  const { project, invoices, events, designerName, revisions, testimonialStatus, billingLoadError, portalBase, portalLink } = useProjectPortal();
  const progress = Math.max(0, Math.min(100, Number(project.progress_percent) || 0));
  const orderedInvoices = invoices;
  const outstanding = orderedInvoices.find((invoice) => ["proof_submitted", "unpaid", "rejected"].includes(invoice.status));
  const paidAmount = Number(project.amount_paid) || 0;
  const billing = getBillingSummary(project.total_amount, paidAmount, invoices);

  return <>
    <PageHeading section="overview" />
    <section className={styles.projectHero}>
      <div className={styles.projectHeroTop}>
        <div>
          <span className={styles.projectCode}>{project.project_code}</span>
          <h2>{project.service_name_snapshot}</h2>
          <p>{project.package_name_snapshot}{project.output_summary_snapshot ? ` · ${project.output_summary_snapshot}` : ""}</p>
        </div>
        <span className={`${styles.statusBadge} ${statusTone(project.status)}`}>{projectStatus[project.status] ?? project.status}</span>
      </div>
      <div className={styles.progressHeader}><span>Progres pengerjaan</span><strong>{progress}%</strong></div>
      <div className={styles.progressTrack} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Progres pengerjaan"><i style={{ width: `${progress}%` }} /></div>
    </section>

    <div className={styles.overviewGrid}>
      <section className={styles.sectionPanel}>
        <div className={styles.sectionTitle}><h2>Informasi proyek</h2></div>
        <dl className={styles.detailList}>
          <div><dt>Nama klien</dt><dd>{project.customer_name}</dd></div>
          <div><dt>Paket</dt><dd>{project.package_name_snapshot}</dd></div>
          <div><dt>Desainer</dt><dd>{designerName ?? "Menunggu penugasan"}</dd></div>
          <div><dt>Mulai pengerjaan</dt><dd>{dateText(project.start_date)}</dd></div>
          <div><dt>Target selesai</dt><dd>{dateText(project.target_completion_date)}</dd></div>
        </dl>
      </section>

      <section className={styles.sectionPanel}>
        <div className={styles.sectionTitle}><h2>Ringkasan pembayaran</h2><Wallet size={18} /></div>
        <div className={styles.amountLarge}>{billingLoadError ? "Data belum tersedia" : formatIDR(project.total_amount)}</div>
        <div className={styles.amountRows}>
          {!billingLoadError && <><div><span>Harga paket desain</span><strong>{formatIDR(project.base_service_amount ?? billing.baseAmount)}</strong></div><div><span>Revisi tambahan</span><strong>{formatIDR(billing.revisionTotal)}</strong></div>{billing.additionalTotal>0 && <div><span>Biaya tambahan lainnya</span><strong>{formatIDR(billing.additionalTotal)}</strong></div>}</>}
          <div><span>{project.payment_plan === "full" ? "Pembayaran awal (penuh)" : `DP ${project.dp_percentage}%`}</span><strong>{formatIDR(project.payment_plan === "full" ? (project.base_service_amount ?? billing.baseAmount) : (invoices.find(item => item.invoice_type === "dp" && item.status !== "void")?.amount ?? project.dp_amount))}</strong></div>
          <div><span>Sudah dibayar</span><strong>{formatIDR(paidAmount)}</strong></div>
          <div><span>Sisa tagihan</span><strong>{formatIDR(Math.max(Number(project.total_amount) - paidAmount, 0))}</strong></div>
        </div>
        {billingLoadError ? <p className={styles.subtleNote}>Data tagihan belum dapat dibaca. Muat ulang sebelum membayar.</p> : outstanding ? <div className={styles.nextInvoice}><span className={`${styles.statusBadge} ${statusTone(outstanding.status)}`}>{invoiceStatus[outstanding.status] ?? outstanding.status}</span><strong>{outstanding.invoice_number}</strong><span>{formatIDR(outstanding.amount)}</span></div> : paidAmount === Number(project.total_amount) ?  <p className={styles.paidNote}><CheckCircle2 size={15} /> Seluruh tagihan proyek telah lunas.</p> : paidAmount > 0 ? <p className={styles.subtleNote}>DP telah diverifikasi. Sisa {formatIDR(Number(project.total_amount) - paidAmount)} akan ditagihkan setelah preview disetujui dan invoice pelunasan diterbitkan otomatis.</p> : <p className={styles.subtleNote}>Invoice pembayaran belum diterbitkan oleh admin.</p>}
        <Link href={portalLink(`${portalBase}/pembayaran`)} className={styles.textLink}>Buka pembayaran <ArrowRight size={15} /></Link>
      </section>
    </div>

    <section className={styles.sectionPanel}>
      <div className={styles.sectionTitle}><h2>Aktivitas proyek</h2><span>Tahapan pekerjaan</span></div>
      <ActivityTimeline project={project} events={events} invoices={invoices} revisions={revisions} designerName={designerName} testimonialStatus={testimonialStatus} />
      {revisions.length > 0 && <p className={styles.subtleNote}>Terdapat {revisions.length} riwayat pengajuan revisi. <Link href={portalLink(`${portalBase}/desain?tab=revisi`)}>Lihat revisi</Link></p>}
    </section>
  </>;
}

function getWhatsAppConfirmationUrl(project: ReturnType<typeof useProjectPortal>["project"], invoice: ProjectPortalInvoice) {
  const message = [
    "Assalamu'alaikum Admin Kiki Kreator,",
    "",
    "Saya sudah mengirim bukti pembayaran proyek melalui Portal Klien. Mohon bantu verifikasi pembayaran saya.",
    "",
    `Nama: ${project.customer_name}`,
    `No. WhatsApp: ${project.whatsapp_number || "-"}`,
    `Layanan: ${project.service_name_snapshot}`,
    `Kode Proyek: ${project.project_code}`,
    `Nomor Invoice: ${invoice.invoice_number}`,
    `Jenis pembayaran: ${invoice.invoice_type === "full" ? "Pembayaran penuh" : invoice.invoice_type === "dp" ? "DP" : invoice.invoice_type}`,
    `Nominal: ${formatIDR(invoice.amount)}`,
    `Metode Pembayaran: ${invoice.payment_method || "Tidak tercatat"}`,
    "Status: Menunggu verifikasi admin",
    "",
    "Mohon informasikan setelah pembayaran selesai diperiksa. Terima kasih.",
  ].join("\n");
  return `https://wa.me/6281270885153?text=${encodeURIComponent(message)}`;
}

function InvoiceTimeline({ invoice, events }: { invoice: ProjectPortalInvoice; events: ProjectPortalEvent[] }) {
  const matchingEvents = events.filter((event) => event.description.toLowerCase().includes(invoice.invoice_number.toLowerCase()));
  const timeline: Array<{ id: string; title: string; description: string; date: string; state: "done" | "current" | "rejected" }> = [
    { id: `${invoice.id}-created`, title: "Invoice diterbitkan", description: invoice.description || "Tagihan proyek diterbitkan.", date: invoice.created_at, state: "done" },
    ...matchingEvents.map((event) => ({
      id: event.id,
      title: event.title,
      description: event.description,
      date: event.event_date,
      state: (event.event_type === "payment_rejected" ? "rejected" : "done") as "rejected" | "done",
    })),
  ];

  if (invoice.status === "unpaid") timeline.push({ id: `${invoice.id}-waiting`, title: "Menunggu pembayaran", description: "Lakukan pembayaran sesuai nominal invoice, lalu kirim bukti transfer.", date: "", state: "current" });
  if (invoice.status === "proof_submitted" && !matchingEvents.some((event) => event.event_type === "payment_proof_submitted")) timeline.push({ id: `${invoice.id}-proof`, title: "Bukti pembayaran dikirim", description: "Bukti pembayaran diterima dan menunggu pemeriksaan admin.", date: invoice.updated_at, state: "current" });
  if (invoice.status === "proof_submitted") timeline.push({ id: `${invoice.id}-verify`, title: "Verifikasi admin", description: "Admin sedang memeriksa nominal dan bukti transfer.", date: "", state: "current" });
  if (invoice.status === "paid" && !matchingEvents.some((event) => event.event_type === "payment_verified")) timeline.push({ id: `${invoice.id}-paid`, title: "Pembayaran diverifikasi", description: "Pembayaran telah disetujui admin.", date: invoice.verified_at ?? invoice.created_at, state: "done" });
  if (invoice.status === "rejected" && !matchingEvents.some((event) => event.event_type === "payment_rejected")) timeline.push({ id: `${invoice.id}-rejected`, title: "Bukti pembayaran perlu diperbaiki", description: invoice.payment_reference || "Silakan kirim ulang bukti pembayaran yang benar.", date: invoice.verified_at ?? "", state: "rejected" });
  if (invoice.status === "void") timeline.push({ id: `${invoice.id}-void`, title: "Invoice dibatalkan", description: "Invoice ini tidak lagi dapat dibayar.", date: invoice.verified_at ?? "", state: "rejected" });

  return <div className={styles.paymentTimeline}>
    {timeline.map((item) => <article className={styles.paymentTimelineItem} key={item.id}>
      <span className={`${styles.paymentTimelineMarker} ${item.state === "current" ? styles.markerCurrent : item.state === "rejected" ? styles.markerRejected : styles.markerDone}`}>
        {item.state === "done" ? <CheckCircle2 size={13} /> : item.state === "rejected" ? <XCircle size={13} /> : <Clock3 size={13} />}
      </span>
      <div><div className={styles.timelineTop}><strong>{item.title}</strong><time>{dateTimeText(item.date || null)}</time></div><p>{item.description}</p></div>
    </article>)}
  </div>;
}

function PaymentMethodCard({ method, selected, onSelect }: { method: ProjectPortalPaymentMethod; selected: boolean; onSelect: () => void }) {
  const [copied, setCopied] = useState(false);
  async function copyAccount() {
    if (!method.account_number) return;
    try {
      await navigator.clipboard.writeText(method.account_number);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return <div className={`${styles.methodCard} ${selected ? styles.methodSelected : ""}`}>
    <button type="button" className={styles.methodSelect} onClick={onSelect} aria-pressed={selected}>
      <span className={styles.methodRadio}>{selected && <i />}</span>
      <span><strong>{method.name}</strong><small>{method.bank_name || "Metode pembayaran"}</small></span>
    </button>
    {selected && <div className={styles.methodDetails}>
      {method.account_name && <div><small>Atas nama</small><strong>{method.account_name}</strong></div>}
      {method.account_number && <div><small>Nomor rekening / akun</small><div className={styles.accountValue}><strong>{method.account_number}</strong><button type="button" onClick={copyAccount} aria-label="Salin nomor rekening">{copied ? <CheckCircle2 size={15} /> : <Copy size={15} />}{copied ? "Tersalin" : "Salin"}</button></div></div>}
      {method.qr_image_path && <div className={styles.qrBlock}><small>QR pembayaran</small><Image src={method.qr_image_path} alt={`QR pembayaran ${method.name}`} width={180} height={180} unoptimized className={styles.qrImage} /></div>}
      {method.instructions && <div><small>Instruksi pembayaran</small><p>{method.instructions}</p></div>}
    </div>}
  </div>;
}

function PaymentSectionContent({ requestedInvoiceId }: { requestedInvoiceId?: string }) {
  const { project, invoices, events, paymentMethods, allowFullPayment, billingLoadError, portalBase, portalLink, previewMode } = useProjectPortal();
  const [planBusy, setPlanBusy] = useState(false);
  const [planMessage, setPlanMessage] = useState("");
  const [planError, setPlanError] = useState(false);
  const orderedInvoices = invoices.filter((invoice) => invoice.status !== "void");
  const initialInvoice = [...orderedInvoices].reverse().find((invoice) => ["dp", "full"].includes(invoice.invoice_type)) ?? null;
  const finalInvoice = [...orderedInvoices].reverse().find((invoice) => invoice.invoice_type === "final") ?? null;
  const billing = getBillingSummary(project.total_amount, project.amount_paid, invoices);
  const remainingAmount = billing.remaining;
  const showBalanceSummary = invoices.length > 0;
  const balanceStatus = billing.revisionDue > 0 ? "Ada tagihan revisi" : remainingAmount === 0 ? "Lunas"
    : finalInvoice?.status === "proof_submitted" ? "Menunggu verifikasi"
    : finalInvoice?.status === "rejected" ? "Bukti perlu dikirim ulang"
    : finalInvoice ? "Perlu dilunasi" : project.status === "waiting_dp_payment" ? "Menunggu pembayaran awal" : "Dibayar setelah desain disetujui";
  const balanceDescription = billing.revisionDue > 0
    ? "Selesaikan invoice revisi terlebih dahulu agar desainer dapat melanjutkan pengerjaan. Pelunasan paket tidak mencakup biaya revisi yang telah dibayar."
    : remainingAmount === 0 ? "Pembayaran terverifikasi sesuai ringkasan proyek."
    : finalInvoice ? "Selesaikan invoice pelunasan sebelum file final diserahkan."
    : project.status === "waiting_dp_payment" ? "Pilih dan selesaikan pembayaran awal." : "Sisa harga paket ditagihkan setelah preview disetujui.";
  const hasSubmittedOrVerifiedPayment = orderedInvoices.some((invoice) => ["proof_submitted", "paid"].includes(invoice.status));
  const canChoosePlan = Boolean(
    initialInvoice
    && ["unpaid", "rejected"].includes(initialInvoice.status)
    && Number(project.amount_paid) === 0
    && !hasSubmittedOrVerifiedPayment
  );
  const currentPlan = initialInvoice?.invoice_type === "full" ? "full" : "dp";

  async function choosePaymentPlan(plan: "dp" | "full") {
    if (previewMode) return;
    if (!initialInvoice || planBusy || plan === currentPlan) return;
    setPlanBusy(true); setPlanMessage(""); setPlanError(false);
    let reloadAfterSave = false;
    try {
      const response = await fetch("/api/jasa-desain/payment-plan", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = payload?.diagnostic?.message || payload?.diagnostic?.details;
        throw new Error([payload?.error || "Pilihan pembayaran belum dapat diperbarui.", detail].filter(Boolean).join(" "));
      }
      if (!payload?.success) throw new Error("Server belum mengonfirmasi perubahan skema pembayaran.");
      reloadAfterSave = true;
      window.location.reload();
    } catch (error) {
      setPlanError(true);
      setPlanMessage(error instanceof Error ? error.message : "Pilihan pembayaran gagal diperbarui.");
    } finally { if (!reloadAfterSave) setPlanBusy(false); }
  }

  // Keep the initial DP/full invoice as the primary bill while it is still unpaid.
  // Other invoices (final/additional) must not replace the initial payment by array order.
  const initialInvoicePending = initialInvoice && ["unpaid", "rejected"].includes(initialInvoice.status)
    ? initialInvoice
    : null;
  const proofPendingInvoice = initialInvoice?.status === "proof_submitted"
    ? initialInvoice
    : orderedInvoices.find((invoice) => invoice.status === "proof_submitted");
  const nextInvoice = initialInvoicePending
    ?? orderedInvoices.find((invoice) => ["unpaid", "rejected"].includes(invoice.status));
  const lastPaidInvoice = [...orderedInvoices].reverse().find((invoice) => invoice.status === "paid");
  const requestedInvoice = orderedInvoices.find((invoice) => invoice.id === requestedInvoiceId);
  const activeInvoice = requestedInvoice
    ?? proofPendingInvoice
    ?? nextInvoice
    ?? lastPaidInvoice
    ?? orderedInvoices[orderedInvoices.length - 1]
    ?? null;
  // Resolve the saved payment method in the first client render. Avoid an effect
  // that changes the payment subtree immediately after hydration.
  const [paymentSelection, setPaymentSelection] = useState<{ invoiceId: string; methodId: string } | null>(null);
  const savedMethod = paymentMethods.find((method) => method.name === activeInvoice?.payment_method);
  const selectedMethodId = paymentSelection && paymentSelection.invoiceId === activeInvoice?.id
    && paymentMethods.some(method => method.id === paymentSelection.methodId)
    ? paymentSelection.methodId : savedMethod?.id ?? paymentMethods[0]?.id ?? "";
  const setSelectedMethodId = (methodId: string) => {
    if (activeInvoice) setPaymentSelection({ invoiceId: activeInvoice.id, methodId });
  };
  const selectedMethod = paymentMethods.find((method) => method.id === selectedMethodId) ?? null;

  const paidInvoices = orderedInvoices.filter((invoice) => invoice.status === "paid");
  const hasOutstanding = orderedInvoices.some((invoice) => ["unpaid", "rejected", "proof_submitted"].includes(invoice.status));

  return <>
    <PageHeading section="payment" />
    {billingLoadError ? <section className={styles.emptyPanel}><Info size={24}/><strong>Data pembayaran belum dapat diperiksa</strong><p>Muat ulang halaman sebelum melakukan transfer.</p></section> : invoices.length === 0 ? <section className={styles.emptyPanel}><FileText size={24} /><strong>Invoice belum diterbitkan</strong><p>Tagihan akan muncul di sini setelah admin menerbitkan invoice proyek.</p></section> : <>
      {showBalanceSummary && <section className={styles.balancePanel} aria-label="Ringkasan sisa pembayaran">
        <div className={styles.balancePanelTop}>
          <div><small>Sisa pembayaran proyek</small><strong>{formatIDR(remainingAmount)}</strong></div>
          <span>{balanceStatus}</span>
        </div>
        <div className={styles.balancePanelDetails}>
          <div><small>Harga paket</small><b>{formatIDR(project.base_service_amount ?? billing.baseAmount)}</b></div>
          <div><small>Biaya revisi tambahan</small><b>{formatIDR(billing.revisionTotal)}</b></div>
          {billing.additionalTotal>0 && <div><small>Biaya tambahan lainnya</small><b>{formatIDR(billing.additionalTotal)}</b></div>}
          <div><small>Total proyek</small><b>{formatIDR(project.total_amount)}</b></div>
          <div><small>Sudah dibayar</small><b>{formatIDR(project.amount_paid)}</b></div>
          {billing.revisionTotal > 0 && <><div><small>Revisi sudah dibayar</small><b>{formatIDR(billing.revisionPaid)}</b></div><div><small>Revisi belum dibayar</small><b>{formatIDR(billing.revisionDue)}</b></div></>}
        </div>
        <p>{balanceDescription}</p>
      </section>}
      {activeInvoice && <section className={styles.sectionPanel}>
        <div className={styles.sectionTitle}><h2>{activeInvoice.invoice_type === "dp" ? "Pembayaran uang muka" : activeInvoice.invoice_type === "full" ? "Pembayaran penuh" : activeInvoice.invoice_type === "final" ? "Pelunasan proyek" : activeInvoice.invoice_type === "revision" ? "Pembayaran revisi tambahan" : "Tagihan tambahan"}</h2><span className={`${styles.statusBadge} ${statusTone(activeInvoice.status)}`}>{invoiceStatus[activeInvoice.status] ?? activeInvoice.status}</span></div>
        {canChoosePlan && initialInvoice && <section className={styles.paymentPlanSection}>
          <div className={styles.subSectionHead}><h3>Pilih skema pembayaran</h3><p>Kamu dapat membayar DP terlebih dahulu atau melunasi seluruh biaya sekaligus.</p></div>
          <div className={styles.paymentPlanGrid}>
            <button type="button" className={`${styles.paymentPlanCard} ${currentPlan === "dp" ? styles.paymentPlanSelected : ""}`} onClick={() => choosePaymentPlan("dp")} disabled={previewMode || planBusy}>
              <span className={styles.paymentPlanTop}><strong>Bayar DP</strong>{currentPlan === "dp" && <CheckCircle2 size={16}/>}</span>
              <strong className={styles.paymentPlanAmount}>{formatIDR(project.dp_amount)}</strong>
              <small>{project.dp_percentage}% sekarang · sisa {formatIDR(Math.max(Number(project.total_amount) - Number(project.dp_amount), 0))} dibayar setelah preview disetujui.</small>
            </button>
            {(allowFullPayment || currentPlan === "full") && <button type="button" className={`${styles.paymentPlanCard} ${currentPlan === "full" ? styles.paymentPlanSelected : ""}`} onClick={() => choosePaymentPlan("full")} disabled={previewMode || planBusy}>
              <span className={styles.paymentPlanTop}><strong>Bayar penuh</strong>{currentPlan === "full" && <CheckCircle2 size={16}/>}</span>
              <strong className={styles.paymentPlanAmount}>{formatIDR(project.total_amount)}</strong>
              <small>100% sekarang · tidak ada tagihan pelunasan proyek.</small>
            </button>}
          </div>
          {planBusy && <p className={styles.planFeedback}>Memperbarui pilihan pembayaran...</p>}
          {planMessage && <p role={planError ? "alert" : "status"} className={`${styles.planFeedback} ${planError ? styles.planFeedbackError : ""}`}>{planMessage}</p>}
          <p className={styles.planHint}>Pilihan dapat diubah sebelum bukti pembayaran dikirim. Setelah bukti masuk, pilihan terkunci sampai admin menyelesaikan verifikasi.</p>
        </section>}
        <div className={styles.invoiceSummary}>
          <div><small>Nomor invoice</small><strong>{activeInvoice.invoice_number}</strong></div>
          {activeInvoice.invoice_type === "revision" && <div><small>Rincian</small><strong>{activeInvoice.description}</strong></div>}
          <div><small>Nominal tagihan</small><strong className={styles.invoiceAmount}>{formatIDR(activeInvoice.amount)}</strong></div>
          <div><small>Jatuh tempo</small><strong>{dateText(activeInvoice.due_date)}</strong></div>
          <Link href={portalLink(`${portalBase}/invoice/${activeInvoice.id}`)} className={styles.invoiceDownload}><FileText size={15} /> Lihat invoice</Link>
        </div>
        {activeInvoice.status === "rejected" && <div className={styles.rejectedNotice}><strong>Bukti pembayaran sebelumnya ditolak.</strong><p>{activeInvoice.payment_reference || "Periksa kembali bukti transfer, lalu kirim ulang."}</p></div>}

        {activeInvoice.status === "proof_submitted" && <div className={styles.pendingNotice}><Clock3 size={18} /><div><strong>Bukti pembayaran sudah diterima</strong><p>Admin sedang memeriksa nominal dan bukti transfer. Metode: {activeInvoice.payment_method || "Tidak tercatat"}. Kamu tidak perlu mengunggah ulang atau melakukan pembayaran kedua kali.</p></div></div>}
        {activeInvoice.status === "paid" && <div className={styles.paidNotice}><CheckCircle2 size={18} /><span>Pembayaran telah diverifikasi admin pada {dateTimeText(activeInvoice.verified_at)}. Metode: {activeInvoice.payment_method || "Tidak tercatat"}.</span></div>}

        {!previewMode && activeInvoice.status === "proof_submitted" && <a className={styles.whatsappButton} href={getWhatsAppConfirmationUrl(project, activeInvoice)} target="_blank" rel="noopener noreferrer"><MessageCircle size={17} /> Konfirmasi admin via WhatsApp <ExternalLink size={14} /></a>}

        {activeInvoice.status === "unpaid" || activeInvoice.status === "rejected" ? <>
          <div className={styles.subSectionHead}><h3>Pilih metode pembayaran</h3><p>{previewMode ? "Metode di bawah ini hanya contoh, jangan melakukan transfer." : "Gunakan rekening atau QRIS resmi berikut."}</p></div>
          {paymentMethods.length ? <div className={styles.methodList}>{paymentMethods.map((method) => <PaymentMethodCard key={method.id} method={method} selected={selectedMethodId === method.id} onSelect={() => setSelectedMethodId(method.id)} />)}</div> : <div className={styles.warningNotice}><Info size={16} /> Metode pembayaran belum tersedia. Jangan melakukan transfer sebelum informasi pembayaran resmi ditampilkan.</div>}
          {selectedMethod && <div className={styles.proofSection}>
            <div className={styles.subSectionHead}><h3>Konfirmasi pembayaran</h3><p>{previewMode ? "Contoh area konfirmasi pembayaran." : "Setelah transfer, unggah bukti pembayaran untuk diperiksa admin."}</p></div>
            {previewMode ? <p className={styles.infoNotice}>Unggah bukti dinonaktifkan dalam mode pengujian.</p> : <PaymentProofForm key={activeInvoice.id} invoiceId={activeInvoice.id} paymentMethodId={selectedMethod.id} />}
          </div>}
        </> : null}

        <div className={styles.timelineBlock}>
          <div className={styles.subSectionHead}><h3>Riwayat pembayaran</h3></div>
          <InvoiceTimeline invoice={activeInvoice} events={events} />
        </div>
      </section>}

      <section className={styles.sectionPanel}>
        <div className={styles.sectionTitle}><h2>Riwayat tagihan</h2><span>{invoices.length} invoice</span></div>
        <div className={styles.invoiceHistory}>
          {invoices.map((invoice) => <div className={styles.invoiceHistoryRow} key={invoice.id}>
            <div><strong>{invoice.invoice_number}</strong><small>{invoice.invoice_type === "dp" ? "DP" : invoice.invoice_type === "full" ? "PEMBAYARAN PENUH" : invoice.invoice_type === "revision" ? invoice.description : invoice.invoice_type.toUpperCase()} · {dateText(invoice.created_at)}</small></div>
            <strong>{formatIDR(invoice.amount)}</strong>
            <span className={`${styles.statusBadge} ${statusTone(invoice.status)}`}>{invoiceStatus[invoice.status] ?? invoice.status}</span>
            <div><Link href={portalLink(`${portalBase}/invoice/${invoice.id}`)} className={styles.invoiceHistoryLink}>Lihat invoice</Link>{["unpaid", "rejected", "proof_submitted"].includes(invoice.status) && <Link href={portalLink(`${portalBase}/pembayaran?invoice=${invoice.id}`)} className={styles.invoiceHistoryLink}>{invoice.status === "proof_submitted" ? " Lihat status" : " Bayar"}</Link>}</div>
          </div>)}
        </div>
        {!hasOutstanding && paidInvoices.length === orderedInvoices.length && Number(project.amount_paid) === Number(project.total_amount) && <p className={styles.paidNote}><CheckCircle2 size={15} /> Seluruh tagihan proyek telah lunas dan diverifikasi.</p>}

      </section>
    </>}
  </>;
}


// The payment portal reads private, live invoice data. In some Next.js
// navigation/hydration paths the server snapshot and the browser's first
// context snapshot can differ for one render. Keep the server HTML and the
// browser's first render identical; mount the data-dependent payment tree only
// after hydration. This is deliberately scoped to the payment page.
function PaymentSection({ requestedInvoiceId }: { requestedInvoiceId?: string }) {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    setIsReady(true);
  }, []);

  if (!isReady) {
    return (
      <>
        <PageHeading section="payment" />
        <section className={styles.sectionPanel} role="status" aria-live="polite" aria-busy="true">
          <div className={styles.sectionTitle}>
            <h2>Menyiapkan pembayaran</h2>
          </div>
          <p className={styles.emptyText}>Memuat invoice dan metode pembayaran proyek...</p>
        </section>
      </>
    );
  }

  return <PaymentSectionContent requestedInvoiceId={requestedInvoiceId} />;
}

function ScheduleSection() {
  const { project, events } = useProjectPortal();
  const scheduleEvents = events.filter((event) =>
    !["payment_proof_submitted", "payment_verified", "payment_rejected"].includes(event.event_type)
    && !/klien memilih pembayaran|tagihan awal diperbarui/i.test(`${event.title} ${event.description}`),
  );

  return <>
    <PageHeading section="schedule" />
    <section className={styles.sectionPanel}>
      <div className={styles.sectionTitle}><h2>Kalender proyek</h2></div>
      <ProjectScheduleCalendar startDate={project.start_date} targetDate={project.target_completion_date} events={scheduleEvents} />
    </section>
  </>;
}

function RevisionSection() {
  const { project, revisions, invoices, billingLoadError, portalBase, portalLink, previewMode } = useProjectPortal();
  const quota = getRevisionQuota(revisions, project.free_revision_count, project.additional_revision_fee);
  const activeRevision = revisions.some(isActiveRevision);
  const openRevisionInvoice = invoices.some(item => ["revision","additional"].includes(item.invoice_type) && !["paid", "void"].includes(item.status));
  const canRequest = project.status === "waiting_customer_review" && !activeRevision && !openRevisionInvoice && !billingLoadError;

  return <>
    <section className={styles.sectionPanel}>
      <div className={styles.revisionSummary}>
        <div><small>Revisi gratis terpakai</small><strong>{quota.freeUsed} dari {project.free_revision_count}</strong></div>
        <div><small>Sisa revisi gratis</small><strong>{quota.freeRemaining} kali</strong></div>
        <div><small>Revisi di luar kuota</small><strong>{quota.extraUsed} kali</strong></div>
        <div><small>Biaya revisi tambahan</small><strong>{formatIDR(project.additional_revision_fee)} / revisi</strong></div>
      </div>
      {billingLoadError && <p className={styles.warningNotice}><Info size={16}/> Data revisi belum dapat diperiksa. Muat ulang sebelum melanjutkan.</p>}
      {revisions.length ? <div className={styles.revisionList}>
        {[...revisions].reverse().map((revision) => {
          const invoice = getRevisionInvoice(revision.id, invoices);
          const statusText = revision.status === "rejected" ? "Dibatalkan/ditolak"
            : isActiveRevision(revision) && Number(revision.additional_fee) > 0 && invoice && invoice.status !== "paid"
              ? invoiceStatus[invoice.status] ?? invoice.status
              : isActiveRevision(revision) && invoice?.status === "paid" && revision.status !== "in_progress" ? "Lunas · siap dikerjakan"
                : revisionStatus[revision.status] ?? revision.status;
          return <article className={styles.revisionItem} key={revision.id}>
            <div className={styles.revisionItemTop}><strong>Revisi #{revision.revision_number}</strong><span className={`${styles.statusBadge} ${statusTone(invoice?.status ?? revision.status)}`}>{statusText}</span></div>
            <p>{revision.description}</p>
            <div className={styles.revisionReferences}>{safeReferenceLinks(revision.attachment_paths).map((url, index) => <a key={url+index} href={url} target="_blank" rel="noopener noreferrer">Referensi {index+1}</a>)}</div>
            <div className={styles.revisionMeta}><span>Diajukan {dateTimeText(revision.requested_at)}</span>{revision.additional_fee > 0 && <strong>{formatIDR(revision.additional_fee)}</strong>}</div>
            {!billingLoadError && revision.status !== "rejected" && <div className={styles.revisionActions}>
              {!previewMode && revision.status === "awaiting_payment_approval" && <ApproveRevisionFeeButton revisionId={revision.id} fee={Number(revision.additional_fee)} />}
              {invoice && ["unpaid", "rejected", "proof_submitted"].includes(invoice.status) && <Link href={portalLink(`${portalBase}/pembayaran?invoice=${invoice.id}`)} className={styles.textLink}>{invoice.status === "proof_submitted" ? "Lihat status pembayaran" : "Bayar revisi"} <ArrowRight size={15}/></Link>}
              {!previewMode && canCancelRevision(revision, invoice) && <CancelRevisionButton revisionId={revision.id}/>}
            </div>}
          </article>;
        })}
      </div> : <p className={styles.emptyText}>Belum ada pengajuan revisi.</p>}
    </section>

    {canRequest && <section className={styles.sectionPanel}><div className={styles.sectionTitle}><h2>Ajukan revisi</h2></div>{previewMode ? <p className={styles.infoNotice}>Pengajuan revisi dinonaktifkan dalam mode pengujian.</p> : <RevisionRequestForm nextFee={quota.nextFee}/>}</section>}
    {(activeRevision || openRevisionInvoice) && <p className={styles.infoNotice}><Info size={16} /> {revisions.some(item => item.status === "awaiting_payment_approval") ? "Setujui biaya atau batalkan pengajuan revisi untuk melanjutkan." : openRevisionInvoice ? "Selesaikan pembayaran revisi agar pengerjaan dapat dimulai." : "Revisi sedang diproses. Form berikutnya tersedia setelah preview terbaru dibagikan."}</p>}
    {canRequest && <section className={styles.approvalCard}>
      <div><h2>Persetujuan desain</h2><p>Jika preview sudah sesuai, setujui desain agar proses berikutnya dapat dilanjutkan.</p></div>
      {previewMode ? <p className={styles.infoNotice}>Persetujuan dinonaktifkan dalam mode pengujian.</p> : <ApproveDesignButton />}
    </section>}
    {!canRequest && !activeRevision && !openRevisionInvoice && !billingLoadError && <p className={styles.infoNotice}><Info size={16} /> Formulir revisi akan tersedia setelah tim desain membagikan preview untuk diperiksa.</p>}
  </>;
}

function FilesSection() {
  const { files, project } = useProjectPortal();
  const previews = files.filter((file) => file.fileCategory === "preview").slice().sort((a,b) => b.createdAt.localeCompare(a.createdAt));

  return <>
    <section className={styles.sectionPanel}>
      <div className={styles.sectionTitle}><h2>Preview desain</h2><span>{previews.length} file</span></div>
      {previews.length ? <div className={styles.fileList}>{previews.map((file, index) => <article className={styles.fileRow} key={file.id}>
        <span className={styles.fileIcon}><FileText size={18} /></span>
        <div><strong>{file.fileName}{index === 0 ? " · Terbaru" : ""}</strong><small>{(file.fileSize / (1024 * 1024)).toFixed(2)} MB · {dateTimeText(file.createdAt)}</small></div>
        {file.url ? <a href={file.url} target="_blank" rel="noreferrer"><Download size={14} /> Buka file</a> : <span className={styles.fileUnavailable}>File tidak tersedia</span>}
      </article>)}</div> : <p className={styles.emptyText}>Belum ada preview desain yang dibagikan.</p>}
    </section>

    <section className={styles.finalDeliveryNotice}>
      <div className={styles.finalDeliveryIcon}><MessageCircle size={18}/></div>
      <div>
        <strong>Penyerahan file final melalui WhatsApp</strong>
        <p>{project.status === "completed"
          ? "Admin Kiki Kreator telah mengonfirmasi file final dikirim melalui WhatsApp. Jika belum menerimanya, silakan hubungi tim melalui percakapan WhatsApp yang digunakan saat pemesanan."
          : project.status === "waiting_final_delivery"
            ? "Desain telah disetujui dan pembayaran sudah lunas. Admin Kiki Kreator akan mengirim file final melalui WhatsApp."
            : project.status === "waiting_final_payment"
              ? "Setelah invoice pelunasan diverifikasi, admin akan mengirim file final melalui WhatsApp."
              : "Admin akan mengirim file final melalui WhatsApp setelah preview disetujui dan seluruh pembayaran diverifikasi."}</p>
      </div>
    </section>
  </>;
}

function DesignWorkspaceSection({ initialTab }: { initialTab: "files" | "revision" }) {
  const [activeTab, setActiveTab] = useState<"files" | "revision">(initialTab);
  useEffect(() => setActiveTab(initialTab), [initialTab]);
  const { files, revisions } = useProjectPortal();

  return <>
    <PageHeading section="design" />
    <div className={styles.designWorkspace}>
      <div className={styles.designTabs} role="tablist" aria-label="Area desain proyek">
        <button
          type="button"
          role="tab"
          id="design-files-tab"
          aria-controls="design-workspace-panel"
          aria-selected={activeTab === "files"}
          className={`${styles.designTab} ${activeTab === "files" ? styles.designTabActive : ""}`}
          onClick={() => setActiveTab("files")}
        >
          <FileText size={16} />
          <span>File desain</span>
          <small>{files.length}</small>
        </button>
        <button
          type="button"
          role="tab"
          id="design-revision-tab"
          aria-controls="design-workspace-panel"
          aria-selected={activeTab === "revision"}
          className={`${styles.designTab} ${activeTab === "revision" ? styles.designTabActive : ""}`}
          onClick={() => setActiveTab("revision")}
        >
          <MessageCircle size={16} />
          <span>Revisi desain</span>
          <small>{revisions.length}</small>
        </button>
      </div>
      <div
        id="design-workspace-panel"
        className={styles.designTabContent}
        role="tabpanel"
        aria-labelledby={activeTab === "files" ? "design-files-tab" : "design-revision-tab"}
      >
        {activeTab === "files" ? <FilesSection /> : <RevisionSection />}
      </div>
    </div>
  </>;
}

export default function ProjectPortalSection({ section, initialTab = "files", requestedInvoiceId }: { section: PortalSection; initialTab?: "files" | "revision"; requestedInvoiceId?: string }) {
  // The portal context is provided by the server layout as serialized props.
  // Render the same data-driven tree on the server and on the browser's first
  // render. Do not gate the entire page behind useEffect/isHydrated: that gate
  // caused the server to emit a loading <section> while the browser sometimes
  // rendered the real PageHeading/content during route hydration.
  switch (section) {
    case "payment": return <PaymentSection requestedInvoiceId={requestedInvoiceId} />;
    case "schedule": return <ScheduleSection />;
    case "design": return <DesignWorkspaceSection initialTab={initialTab} />;
    case "revision": return <RevisionSection />;
    case "files": return <FilesSection />;
    default: return <OverviewSection />;
  }
}
