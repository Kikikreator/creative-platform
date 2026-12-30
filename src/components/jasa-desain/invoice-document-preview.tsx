import Image from "next/image";
import styles from "./invoice-document-preview.module.css";

export type InvoicePreviewRecord = {
  invoice_number: string;
  invoice_type: string;
  description?: string | null;
  amount: number | string;
  status: string;
  due_date?: string | null;
  created_at: string;
};

export type InvoicePreviewProject = {
  project_code: string;
  customer_name: string;
  whatsapp_number: string;
  customer_email?: string | null;
  business_name?: string | null;
  service_name_snapshot: string;
  package_name_snapshot: string;
  output_summary_snapshot: string;
  total_amount: number | string;
  base_service_amount?: number | string | null;
  dp_percentage: number | string;
  dp_amount: number | string;
  amount_paid: number | string;
};

type Props = {
  invoice: InvoicePreviewRecord;
  project: InvoicePreviewProject;
};

function formatIDR(value: number | string) {
  const amount = Number(value);
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function formatDate(value: string | null | undefined) {
  if (!value) return "-";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function invoiceTypeLabel(type: string) {
  const labels: Record<string, string> = {
    dp: "INVOICE UANG MUKA (DP)",
    full: "INVOICE PEMBAYARAN PENUH",
    final: "INVOICE PELUNASAN",
    revision: "INVOICE REVISI",
    additional: "INVOICE TAMBAHAN",
  };
  return labels[type] ?? "INVOICE JASA DESAIN";
}

function invoiceStatusLabel(status: string) {
  const labels: Record<string, string> = {
    unpaid: "Belum dibayar",
    proof_submitted: "Menunggu verifikasi pembayaran",
    paid: "Lunas",
    rejected: "Bukti pembayaran ditolak",
    void: "Dibatalkan",
  };
  return labels[status] ?? status;
}

export default function InvoiceDocumentPreview({ invoice, project }: Props) {
  const lineItem = ["dp", "full", "final"].includes(invoice.invoice_type)
    ? project.output_summary_snapshot || "Layanan jasa desain sesuai rincian pesanan."
    : invoice.description || project.output_summary_snapshot || "Layanan jasa desain sesuai rincian pesanan.";

  const base = Number(project.base_service_amount ?? project.total_amount);
  const summaryRows: Array<[string, string, boolean]> = [
    ["Harga paket desain", formatIDR(base), false],
    ["Biaya tambahan (termasuk revisi)", formatIDR(Math.max(0, Number(project.total_amount) - base)), false],
    ["Total nilai proyek", formatIDR(project.total_amount), false],
    ["Sudah dibayar", formatIDR(project.amount_paid), false],
    [invoice.status === "void" ? "Nominal invoice dibatalkan" : "Nominal invoice ini", formatIDR(invoice.amount), true],
    ["Sisa tagihan saat ini", formatIDR(Math.max(0, Number(project.total_amount) - Number(project.amount_paid))), false],
  ];

  return (
    <article className={styles.paper} aria-label={`Dokumen invoice ${invoice.invoice_number}`}>
      <header className={styles.documentHeader}>
        <div className={styles.brand}>
          <span className={styles.brandLogo}>
            <Image src="/logo_brand.png" alt="Kiki Kreator" width={64} height={64} priority />
          </span>
          <span className={styles.brandText}>
            <strong>Kiki Kreator</strong>
            <small>Jasa Desain</small>
          </span>
        </div>
        <div className={styles.invoiceIdentity}>
          <strong>{invoiceTypeLabel(invoice.invoice_type)}</strong>
          <span>{invoice.invoice_number}</span>
          <small>Tanggal terbit: {formatDate(invoice.created_at)}</small>
          <small>Jatuh tempo: {formatDate(invoice.due_date)}</small>
        </div>
      </header>

      <div className={styles.brandRule} />

      <section className={styles.parties}>
        <div>
          <span className={styles.eyebrow}>Diterbitkan oleh</span>
          <strong>Kiki Kreator</strong>
          <span>Jasa Desain</span>
        </div>
        <div>
          <span className={styles.eyebrow}>Ditagihkan kepada</span>
          <strong>{project.customer_name}</strong>
          {project.business_name ? <span>{project.business_name}</span> : null}
          <span>WhatsApp: {project.whatsapp_number}</span>
          {project.customer_email ? <span>Email: {project.customer_email}</span> : null}
        </div>
      </section>

      <section className={styles.projectDetails} aria-label="Informasi proyek">
        <div>
          <span>Kode proyek</span>
          <strong>{project.project_code}</strong>
        </div>
        <div>
          <span>Layanan</span>
          <strong>{project.service_name_snapshot}</strong>
        </div>
        <div>
          <span>Paket</span>
          <strong>{project.package_name_snapshot}</strong>
        </div>
      </section>

      <section className={styles.lineItems}>
        <div className={styles.tableHeader}>
          <strong>Rincian tagihan</strong>
          <strong>Jumlah</strong>
        </div>
        <div className={styles.lineItem}>
          <p>{lineItem}</p>
          <strong>{formatIDR(invoice.amount)}</strong>
        </div>
      </section>

      <section className={styles.paymentSummary}>
        <div className={styles.summaryTitle}>Ringkasan pembayaran</div>
        {summaryRows.map(([label, value, emphasis]) => (
          <div className={`${styles.summaryRow} ${emphasis ? styles.summaryEmphasis : ""}`} key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
        <div className={styles.invoiceStatus}>
          <span>Status invoice</span>
          <strong>{invoiceStatusLabel(invoice.status)}</strong>
        </div>
      </section>

      <footer className={styles.documentFooter}>
        <span>Dokumen elektronik diterbitkan oleh Kiki Kreator – Jasa Desain.</span>
        <strong>{project.project_code}</strong>
      </footer>
    </article>
  );
}
