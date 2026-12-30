import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Download, FileText } from "lucide-react";
import InvoiceDocumentPreview from "@/components/jasa-desain/invoice-document-preview";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { formatIDR } from "../../../catalog-data";
import styles from "./invoice-preview.module.css";

type PageProps = { params: Promise<{ invoiceId: string }> };

export const metadata = {
  title: "Pratinjau Invoice | Admin Kiki Kreator",
  robots: { index: false, follow: false },
};

export default async function AdminInvoicePreviewPage({ params }: PageProps) {
  const context = await getDesignAdminContext();
  if (!context) redirect("/jasa-desain/login?next=%2Fjasa-desain%2Fadmin%2Finvoice");
  const { invoiceId } = await params;
  const { data: invoice, error } = await context.supabase
    .from("design_invoices")
    .select("id,invoice_number,invoice_type,description,amount,status,due_date,created_at,project_id")
    .eq("id", invoiceId)
    .maybeSingle();
  if (error || !invoice) notFound();

  const { data: project, error: projectError } = await context.supabase
    .from("design_orders")
    .select("id,project_code,customer_name,whatsapp_number,customer_email,business_name,service_name_snapshot,package_name_snapshot,output_summary_snapshot,total_amount,base_service_amount,dp_percentage,dp_amount,amount_paid")
    .eq("id", invoice.project_id)
    .maybeSingle();
  if (projectError || !project) notFound();

  return (
    <main className={styles.page}>
      <header className={styles.toolbar}>
        <div className={styles.heading}>
          <span className={styles.icon}><FileText size={19} /></span>
          <div><h1>Pratinjau invoice</h1><p>{invoice.invoice_number}</p></div>
        </div>
        <div className={styles.actions}>
          <Link href="/jasa-desain/admin/pesanan" className={styles.backButton}><ArrowLeft size={15} /> Kembali</Link>
          <a href={`/api/jasa-desain/admin/invoice/${invoice.id}/pdf?download=1`} className={styles.downloadButton}><Download size={15} /> Unduh PDF</a>
        </div>
      </header>
      <section className={styles.previewMeta}>
        <div><small>Jenis invoice</small><strong>{invoice.invoice_type.toUpperCase()}</strong></div>
        <div><small>Nominal tagihan</small><strong>{formatIDR(invoice.amount)}</strong></div>
        <div><small>Status</small><strong>{invoice.status === "paid" ? "Lunas" : invoice.status === "proof_submitted" ? "Menunggu verifikasi" : invoice.status === "rejected" ? "Bukti ditolak" : invoice.status === "void" ? "Dibatalkan" : "Belum dibayar"}</strong></div>
      </section>
      <section className={styles.documentFrame} aria-label="Dokumen invoice">
        <InvoiceDocumentPreview invoice={invoice} project={project} />
      </section>
    </main>
  );
}
