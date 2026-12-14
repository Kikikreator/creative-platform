import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, FileText } from "lucide-react";
import InvoiceDocumentPreview from "@/components/jasa-desain/invoice-document-preview";
import { formatIDR } from "../../../catalog-data";
import { getProjectPortalData } from "@/lib/jasa-desain/project-portal-data";
import styles from "./invoice-preview.module.css";

type PageProps = { params: Promise<{ invoiceId: string }> };

export const metadata = {
  title: "Pratinjau Invoice | Portal Klien Kiki Kreator",
  robots: { index: false, follow: false },
};

export default async function CustomerInvoicePreviewPage({ params }: PageProps) {
  const [{ invoiceId }, data] = await Promise.all([params, getProjectPortalData()]);
  const invoice = data.invoices.find((item) => item.id === invoiceId);
  if (!invoice) notFound();

  return (
    <main className={styles.page}>
      <header className={styles.toolbar}>
        <div className={styles.heading}>
          <span className={styles.icon}><FileText size={19} /></span>
          <div>
            <h1>Pratinjau invoice</h1>
            <p>{invoice.invoice_number} · {data.project.project_code}</p>
          </div>
        </div>
        <div className={styles.actions}>
          <Link href="/jasa-desain/proyek/pembayaran" className={styles.backButton}><ArrowLeft size={15} /> Kembali</Link>
          <a href={`/api/jasa-desain/proyek/invoice/${invoice.id}/pdf?download=1`} className={styles.downloadButton}><Download size={15} /> Unduh PDF</a>
        </div>
      </header>

      <section className={styles.previewMeta}>
        <div><small>Nomor invoice</small><strong>{invoice.invoice_number}</strong></div>
        <div><small>Nominal tagihan</small><strong>{formatIDR(invoice.amount)}</strong></div>
        <div><small>Status</small><strong>{invoice.status === "paid" ? "Lunas" : invoice.status === "proof_submitted" ? "Menunggu verifikasi" : invoice.status === "rejected" ? "Bukti ditolak" : invoice.status === "void" ? "Dibatalkan" : "Belum dibayar"}</strong></div>
      </section>

      <section className={styles.documentFrame} aria-label="Dokumen invoice">
        <InvoiceDocumentPreview invoice={invoice} project={data.project} />
      </section>
    </main>
  );
}
