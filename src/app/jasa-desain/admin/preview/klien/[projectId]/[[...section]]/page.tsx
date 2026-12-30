import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { createDummyPortalData, DUMMY_STAGES, getDummyStage, withDummyStage } from "@/lib/jasa-desain/dummy-portal-data";
import ProjectPortalShell from "@/app/jasa-desain/proyek/project-portal-shell";
import ProjectPortalSection, { type PortalSection } from "@/app/jasa-desain/proyek/project-portal-section";
import InvoiceDocumentPreview from "@/components/jasa-desain/invoice-document-preview";
import invoiceStyles from "@/app/jasa-desain/proyek/invoice/[invoiceId]/invoice-preview.module.css";
import { ArrowLeft, FileText } from "lucide-react";

export const metadata = { title: "Mode Pengujian Portal Klien", robots: { index: false, follow: false } };
type Props = { params: Promise<{ projectId: string; section?: string[] }>; searchParams: Promise<{ tab?: string; invoice?: string; simulasi?: string }> };

export default async function ClientPreviewPage({ params, searchParams }: Props) {
  await connection();
  const [{ projectId, section = [] }, query] = await Promise.all([params, searchParams]);
  const page = section[0] ?? "";
  if (projectId !== "dummy" || (page === "invoice" ? section.length !== 2 : section.length > 1 || !["", "pembayaran", "jadwal", "desain", "revisi", "file", "testimoni"].includes(page))) notFound();
  if (!await getDesignAdminContext()) notFound();
  const stage = getDummyStage(query.simulasi);
  const data = createDummyPortalData(stage);
  const previewBase = "/jasa-desain/admin/preview/klien/dummy";
  const invoice = page === "invoice" ? data.invoices.find(item => item.id === section[1]) : null;
  if (page === "invoice" && !invoice) notFound();
  if (page === "testimoni" && data.project.status !== "completed") notFound();
  const sections: Record<string, PortalSection> = { "": "overview", pembayaran: "payment", jadwal: "schedule", desain: "design", revisi: "revision", file: "files" };
  return <ProjectPortalShell key={stage} data={data} previewBase={previewBase} previewStage={stage}>
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <span className="mr-1 text-xs font-semibold text-[#465549]">Simulasi tahap</span>
      {DUMMY_STAGES.map(item => <Link key={item.id} href={withDummyStage(previewBase, item.id)} prefetch={false} aria-current={stage === item.id ? "page" : undefined} className={`rounded-lg border px-3 py-2 text-xs font-medium ${stage === item.id ? "border-green-200 bg-green-50 text-green-700" : "border-gray-200 bg-white text-gray-600"}`}>{item.label}</Link>)}
    </div>
    {invoice ? <main className={invoiceStyles.page}>
      <header className={invoiceStyles.toolbar}>
        <div className={invoiceStyles.heading}><span className={invoiceStyles.icon}><FileText size={19}/></span><div><h1>Pratinjau invoice</h1><p>{invoice.invoice_number} · {data.project.project_code}</p></div></div>
        <Link href={withDummyStage(`${previewBase}/pembayaran`, stage)} className={invoiceStyles.backButton}><ArrowLeft size={15}/> Kembali</Link>
      </header>
      <section className={invoiceStyles.documentFrame} aria-label="Dokumen invoice"><p className="mb-3 text-center text-xs font-bold text-amber-700">SIMULASI · BUKAN TAGIHAN NYATA</p><InvoiceDocumentPreview invoice={invoice} project={data.project}/></section>
    </main> : page === "testimoni" ? <div className="space-y-3">
      <h1 className="text-2xl font-bold text-[#17211A]">Rating &amp; testimoni</h1>
      <div className="max-w-2xl rounded-xl border border-[#E5E7EB] bg-white p-5 text-sm">
        <strong>{data.testimonialStatus ? "Testimoni sudah dikirim" : "Belum ada testimoni"}</strong>
        <p className="mt-2 text-[#64748B]">{data.testimonialStatus === "published" ? "Testimoni telah diterbitkan." : data.testimonialStatus === "pending" ? "Testimoni sedang diperiksa admin." : data.testimonialStatus ? "Testimoni belum diterbitkan." : "Form penilaian dinonaktifkan dalam simulasi."}</p>
      </div>
    </div> : <ProjectPortalSection section={sections[page]} initialTab={query.tab === "revisi" || page === "revisi" ? "revision" : "files"} requestedInvoiceId={query.invoice}/>}
  </ProjectPortalShell>;
}
