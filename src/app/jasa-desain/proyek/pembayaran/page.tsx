import ProjectPortalSection from "../project-portal-section";
export const metadata = { title: "Pembayaran | Portal Klien Kiki Kreator" };
export default async function ProjectPaymentPage({ searchParams }: { searchParams: Promise<{ invoice?: string | string[] }> }) {
  const { invoice } = await searchParams;
  return <ProjectPortalSection section="payment" requestedInvoiceId={typeof invoice === "string" ? invoice : undefined} />;
}
