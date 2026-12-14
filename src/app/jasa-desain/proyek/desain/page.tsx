import ProjectPortalSection from "../project-portal-section";

export const metadata = { title: "Desain & Revisi | Portal Klien Kiki Kreator" };

type PageProps = {
  searchParams: Promise<{ tab?: string | string[] }>;
};

export default async function ProjectDesignPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const requestedTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const initialTab = requestedTab === "revisi" ? "revision" : "files";
  return <ProjectPortalSection section="design" initialTab={initialTab} />;
}
