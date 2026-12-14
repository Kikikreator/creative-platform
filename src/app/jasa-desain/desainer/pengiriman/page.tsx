import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getDesignPeriod } from "@/lib/jasa-desain/admin-period";
import DesignerWorkspace from "../designer-workspace";
import { getDesignerWorkspaceData } from "../designer-data";

export const metadata = { title: "Pengiriman Desain | Workspace Desainer Kiki Kreator" };

type Props = { searchParams: Promise<{ bulan?: string }> };

export default async function DesignerDeliveryPage({ searchParams }: Props) {
  await connection();
  const [data, params] = await Promise.all([getDesignerWorkspaceData(), searchParams]);
  if (!data) redirect("/jasa-desain/login?next=%2Fjasa-desain%2Fdesainer%2Fpengiriman");
  if (!data.team) redirect("/jasa-desain/login?reason=staff-not-assigned");
  const period = getDesignPeriod(params.bulan);
  return <DesignerWorkspace projects={data.projects} loadError={data.loadError} initialView="delivery" monthKey={period.key} />;
}
