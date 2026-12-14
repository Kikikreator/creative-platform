import type { ReactNode } from "react";
import { getProjectPortalData } from "@/lib/jasa-desain/project-portal-data";
import ProjectPortalShell from "./project-portal-shell";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Portal Klien | Kiki Kreator Jasa Desain",
  robots: { index: false, follow: false },
};

export default async function ProjectPortalLayout({ children }: { children: ReactNode }) {
  const data = await getProjectPortalData();
  return <ProjectPortalShell data={data}>{children}</ProjectPortalShell>;
}
