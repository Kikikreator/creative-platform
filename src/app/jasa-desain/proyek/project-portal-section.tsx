"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight, CheckCircle2, Clock3, Copy,
  ExternalLink, FileText, Info, MessageCircle, Wallet, XCircle,
} from "lucide-react";
import { formatIDR } from "../catalog-data";
import type {
  ProjectPortalEvent, ProjectPortalInvoice, ProjectPortalPaymentMethod,
} from "@/lib/jasa-desain/project-portal-data";
import { useProjectPortal } from "./project-portal-shell";
import PaymentProofForm from "./payment-proof-form";
import ProjectScheduleCalendar from "./project-schedule-calendar";
import { getBillingSummary } from "@/lib/jasa-desain/revision-billing";
import { finalInvoiceBreakdown } from "@/lib/jasa-desain/final-billing";
import styles from "./project-portal-section.module.css";

export type PortalSection = "overview" | "payment" | "schedule";

const projectStatus: Record<string, string> = {
  waiting_dp_payment: "Menunggu pembayaran awal", scheduled: "Terjadwal", in_progress: "Dalam pengerjaan",
  waiting_customer_review: "Menunggu ACC via WhatsApp", revision: "Dalam revisi",
  waiting_final_payment: "Menunggu pelunasan", waiting_final_delivery: "Menunggu pengiriman file final",
  completed: "Selesai", cancelled: "Dibatalkan", on_hold: "Ditunda",
};
const invoiceStatus: Record<string, string> = {
  unpaid: "Belum dibayar", proof_submitted: "Menunggu verifikasi", paid: "Lunas",
  rejected: "Bukti ditolak", void: "Dibatalkan",
};
const pageTitles: Record<PortalSection, string> = {
  overview: "Ringkasan proyek", payment: "Pembayaran", schedule: "Jadwal & progres",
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
  designerName,
  testimonialStatus,
}: {
  project: ReturnType<typeof useProjectPortal>["project"];
  events: ProjectPortalEvent[];
  invoices: ProjectPortalInvoice[];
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
  const approvalEvent = findEvent("design_approved");
  const progressEvent = [...events].reverse().find((event) => event.event_type === "progress_updated") ?? null;
  const finalHandoverStarted = ["waiting_final_delivery", "completed"].includes(project.status);

  const initialPaymentPaid = initialInvoice?.status === "paid";
  const designApproved = Boolean(project.final_acc_confirmed_at || approvalEvent) || ["waiting_final_payment", "waiting_final_delivery", "completed"].includes(project.status);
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
      id: "review-revision",
      title: "Preview, revisi & ACC melalui WhatsApp",
      description: designApproved
        ? "ACC desain telah dicatat oleh admin."
        : project.status === "revision"
          ? "Tim sedang mengerjakan revisi sesuai diskusi WhatsApp."
          : Number(project.progress_percent) === 100 || project.status === "waiting_customer_review"
            ? "Desainer telah memperbarui progres. Pemeriksaan preview dan ACC dilanjutkan melalui WhatsApp."
            : "Tim akan mengirim preview dan mendiskusikan revisi melalui WhatsApp.",
      date: project.final_acc_confirmed_at ?? approvalEvent?.event_date ?? null,
    },
    ...((project.payment_plan === "dp" || finalInvoice || project.status === "waiting_final_payment") ? [{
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
                : "Invoice pelunasan akan tersedia setelah admin mencatat ACC via WhatsApp.",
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
            : "Isi popup rating dan testimoni setelah proyek selesai.",
      date: findEvent("testimonial_submitted")?.event_date ?? null,
    },
  ];

  let currentIndex = 0;
  if (isCompleted) currentIndex = testimonialStatus ? steps.length : steps.length - 1;
  else if (project.status === "waiting_final_delivery") currentIndex = steps.findIndex((step) => step.id === "final-delivery");
  else if (project.status === "waiting_final_payment") currentIndex = steps.findIndex((step) => step.id === "final-payment");
  else if (["waiting_customer_review", "revision"].includes(project.status) || Number(project.progress_percent) === 100) currentIndex = steps.findIndex((step) => step.id === "review-revision");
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
  const { project, invoices, events, designerName, testimonialStatus, billingLoadError, portalBase, portalLink, previewMode } = useProjectPortal();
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

    <section className={styles.finalDeliveryNotice}>
      <div className={styles.finalDeliveryIcon}><MessageCircle size={18}/></div>
      <div><strong>Komunikasi desain melalui WhatsApp</strong><p>Preview, diskusi revisi, persetujuan desain (ACC), dan file final dikirim melalui WhatsApp. Pantau progres, jadwal, serta pembayaran di portal ini.</p>
      {!previewMode && <a className={styles.textLink} href={`https://wa.me/6281270885153?text=${encodeURIComponent(`Halo Admin Kiki Kreator, saya ${project.customer_name} ingin menanyakan proyek ${project.project_code}.`)}`} target="_blank" rel="noopener noreferrer">Hubungi admin <ExternalLink size={14}/></a>}</div>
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
          {!billingLoadError && <><div><span>Harga paket desain</span><strong>{formatIDR(project.base_service_amount ?? billing.baseAmount)}</strong></div><div><span>Revisi tambahan</span><strong>{formatIDR(billing.revisionTotal + Number(project.final_revision_fee ?? 0))}</strong></div>{Number(project.final_legacy_balance ?? 0)>0 && <div><span>Tagihan lama digabung</span><strong>{formatIDR(project.final_legacy_balance ?? 0)}</strong></div>}{billing.additionalTotal>0 && <div><span>Biaya tambahan lainnya</span><strong>{formatIDR(billing.additionalTotal)}</strong></div>}</>}
          <div><span>{project.payment_plan === "full" ? "Pembayaran awal (penuh)" : `DP ${project.dp_percentage}%`}</span><strong>{formatIDR(project.payment_plan === "full" ? (project.base_service_amount ?? billing.baseAmount) : (invoices.find(item => item.invoice_type === "dp" && item.status !== "void")?.amount ?? project.dp_amount))}</strong></div>
          <div><span>Sudah dibayar</span><strong>{formatIDR(paidAmount)}</strong></div>
          <div><span>Sisa tagihan</span><strong>{formatIDR(Math.max(Number(project.total_amount) - paidAmount, 0))}</strong></div>
        </div>
        {billingLoadError ? <p className={styles.subtleNote}>Data tagihan belum dapat dibaca. Muat ulang sebelum membayar.</p> : outstanding ? <div className={styles.nextInvoice}><span className={`${styles.statusBadge} ${statusTone(outstanding.status)}`}>{invoiceStatus[outstanding.status] ?? outstanding.status}</span><strong>{outstanding.invoice_number}</strong><span>{formatIDR(outstanding.amount)}</span></div> : paidAmount === Number(project.total_amount) ?  <p className={styles.paidNote}><CheckCircle2 size={15} /> {project.final_acc_confirmed_at || ["waiting_final_delivery","completed"].includes(project.status) ? "Seluruh tagihan proyek telah lunas." : "Pembayaran awal lunas. Biaya tambahan (jika ada) dicatat saat ACC."}</p> : paidAmount > 0 ? <p className={styles.subtleNote}>DP telah diverifikasi. Sisa {formatIDR(Number(project.total_amount) - paidAmount)} akan ditagihkan setelah ACC dikonfirmasi admin melalui WhatsApp.</p> : <p className={styles.subtleNote}>Invoice pembayaran belum diterbitkan oleh admin.</p>}
        <Link href={portalLink(`${portalBase}/pembayaran`)} className={styles.textLink}>Buka pembayaran <ArrowRight size={15} /></Link>
      </section>
    </div>

    <section className={styles.sectionPanel}>
      <div className={styles.sectionTitle}><h2>Aktivitas proyek</h2><span>Tahapan pekerjaan</span></div>
      <ActivityTimeline project={project} events={events} invoices={invoices} designerName={designerName} testimonialStatus={testimonialStatus} />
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
  const accRecorded = Boolean(project.final_acc_confirmed_at) || ["waiting_final_payment", "waiting_final_delivery", "completed"].includes(project.status);
  const balanceStatus = billing.revisionDue > 0 ? "Ada tagihan revisi" : remainingAmount === 0 ? (accRecorded ? "Lunas" : "Pembayaran awal lunas")
    : finalInvoice?.status === "proof_submitted" ? "Menunggu verifikasi"
    : finalInvoice?.status === "rejected" ? "Bukti perlu dikirim ulang"
    : finalInvoice ? "Perlu dilunasi" : project.status === "waiting_dp_payment" ? "Menunggu pembayaran awal" : "Dibayar setelah desain disetujui";
  const balanceDescription = billing.revisionDue > 0
    ? "Ada tagihan revisi lama. Hubungi admin untuk rekonsiliasi sebelum penerbitan tagihan akhir."
    : remainingAmount === 0 ? (accRecorded ? "Seluruh tagihan telah terverifikasi." : "Pembayaran awal lunas. Biaya revisi tambahan, jika ada, ditagihkan setelah ACC melalui WhatsApp.")
    : finalInvoice ? "Selesaikan invoice pelunasan sebelum file final diserahkan."
    : project.status === "waiting_dp_payment" ? "Pilih dan selesaikan pembayaran awal." : "Sisa harga paket dan biaya revisi (jika ada) ditagihkan setelah ACC dikonfirmasi admin.";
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

  const finalParts = finalInvoiceBreakdown(finalInvoice?.amount ?? 0, project.final_revision_fee, project.final_legacy_balance);
  const legacyActiveInvoice = activeInvoice && ["revision", "additional"].includes(activeInvoice.invoice_type);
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
          <div><small>Biaya revisi tambahan</small><b>{formatIDR(billing.revisionTotal + Number(project.final_revision_fee ?? 0))}</b></div>
          {Number(project.final_legacy_balance ?? 0)>0 && <div><small>Tagihan lama digabung</small><b>{formatIDR(project.final_legacy_balance ?? 0)}</b></div>}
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
              <small>{project.dp_percentage}% sekarang · sisa {formatIDR(Math.max(Number(project.total_amount) - Number(project.dp_amount), 0))} dibayar setelah ACC melalui WhatsApp.</small>
            </button>
            {(allowFullPayment || currentPlan === "full") && <button type="button" className={`${styles.paymentPlanCard} ${currentPlan === "full" ? styles.paymentPlanSelected : ""}`} onClick={() => choosePaymentPlan("full")} disabled={previewMode || planBusy}>
              <span className={styles.paymentPlanTop}><strong>Bayar penuh</strong>{currentPlan === "full" && <CheckCircle2 size={16}/>}</span>
              <strong className={styles.paymentPlanAmount}>{formatIDR(project.total_amount)}</strong>
              <small>100% harga paket sekarang · biaya revisi tambahan, jika ada, ditagihkan setelah ACC.</small>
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
        {activeInvoice.invoice_type === "final" && (finalParts.fee > 0 || finalParts.legacy > 0 || project.final_revision_note) && <div className={styles.amountRows}>
          <div><span>Sisa harga paket</span><strong>{formatIDR(finalParts.serviceBalance)}</strong></div>
          {finalParts.legacy > 0 && <div><span>Tagihan tambahan lama</span><strong>{formatIDR(finalParts.legacy)}</strong></div>}
          <div><span>Biaya revisi tambahan</span><strong>{formatIDR(finalParts.fee)}</strong></div>
          <div><span>Total invoice pelunasan</span><strong>{formatIDR(activeInvoice.amount)}</strong></div>
          {project.final_revision_note && <p className="whitespace-pre-wrap break-words text-xs">Catatan admin: {project.final_revision_note}</p>}
        </div>}
        {activeInvoice.status === "rejected" && <div className={styles.rejectedNotice}><strong>Bukti pembayaran sebelumnya ditolak.</strong><p>{activeInvoice.payment_reference || "Periksa kembali bukti transfer, lalu kirim ulang."}</p></div>}

        {activeInvoice.status === "proof_submitted" && <div className={styles.pendingNotice}><Clock3 size={18} /><div><strong>Bukti pembayaran sudah diterima</strong><p>Admin sedang memeriksa nominal dan bukti transfer. Metode: {activeInvoice.payment_method || "Tidak tercatat"}. Kamu tidak perlu mengunggah ulang atau melakukan pembayaran kedua kali.</p></div></div>}
        {activeInvoice.status === "paid" && <div className={styles.paidNotice}><CheckCircle2 size={18} /><span>Pembayaran telah diverifikasi admin pada {dateTimeText(activeInvoice.verified_at)}. Metode: {activeInvoice.payment_method || "Tidak tercatat"}.</span></div>}

        {!previewMode && activeInvoice.status === "proof_submitted" && <a className={styles.whatsappButton} href={getWhatsAppConfirmationUrl(project, activeInvoice)} target="_blank" rel="noopener noreferrer"><MessageCircle size={17} /> Konfirmasi admin via WhatsApp <ExternalLink size={14} /></a>}

        {legacyActiveInvoice && ["unpaid", "rejected"].includes(activeInvoice.status) ? <p className={styles.infoNotice}>Tagihan lama akan digabung ke pelunasan oleh admin. Jangan transfer terpisah; konfirmasi melalui WhatsApp.</p> : activeInvoice.status === "unpaid" || activeInvoice.status === "rejected" ? <>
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
            <div><Link href={portalLink(`${portalBase}/invoice/${invoice.id}`)} className={styles.invoiceHistoryLink}>Lihat invoice</Link>{["unpaid", "rejected", "proof_submitted"].includes(invoice.status) && <Link href={portalLink(`${portalBase}/pembayaran?invoice=${invoice.id}`)} className={styles.invoiceHistoryLink}>{invoice.status === "proof_submitted" ? " Lihat status" : ["revision","additional"].includes(invoice.invoice_type) ? " Lihat rincian" : " Bayar"}</Link>}</div>
          </div>)}
        </div>
        {!hasOutstanding && paidInvoices.length === orderedInvoices.length && Number(project.amount_paid) === Number(project.total_amount) && <p className={styles.paidNote}><CheckCircle2 size={15} /> {accRecorded ? "Seluruh tagihan proyek telah lunas dan diverifikasi." : "Pembayaran awal telah lunas. Tagihan tambahan, jika ada, akan ditetapkan admin saat ACC."}</p>}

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
    !["payment_proof_submitted", "payment_verified", "payment_rejected", "preview_uploaded", "revision_requested"].includes(event.event_type)
    && !/klien memilih pembayaran|tagihan awal diperbarui/i.test(`${event.title} ${event.description}`),
  );

  return <>
    <PageHeading section="schedule" />
    <section className={styles.sectionPanel}>
      <div className={styles.progressHeader}><span>Progres pengerjaan</span><strong>{project.progress_percent}%</strong></div>
      <div className={styles.progressTrack}><i style={{ width: `${Math.max(0, Math.min(100, Number(project.progress_percent) || 0))}%` }}/></div>
      <p className={styles.subtleNote}>Preview, diskusi revisi, ACC, dan penyerahan file final dilakukan melalui WhatsApp.</p>
    </section>
    <section className={styles.sectionPanel}>
      <div className={styles.sectionTitle}><h2>Kalender proyek</h2></div>
      <ProjectScheduleCalendar startDate={project.start_date} targetDate={project.target_completion_date} events={scheduleEvents} />
    </section>
  </>;
}

export default function ProjectPortalSection({ section, requestedInvoiceId }: { section: PortalSection; requestedInvoiceId?: string }) {
  switch (section) {
    case "payment": return <PaymentSection requestedInvoiceId={requestedInvoiceId} />;
    case "schedule": return <ScheduleSection />;
    default: return <OverviewSection />;
  }
}
