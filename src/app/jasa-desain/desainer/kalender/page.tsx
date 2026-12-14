import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getDesignPeriod } from "@/lib/jasa-desain/admin-period";
import DesignerCalendar from "../designer-calendar";
import { getDesignerWorkspaceData } from "../designer-data";

export const metadata = { title: "Kalender Pekerjaan | Workspace Desainer Kiki Kreator" };

type Props = { searchParams: Promise<{ bulan?: string }> };

export default async function DesignerCalendarPage({ searchParams }: Props) {
  await connection();
  const [data, params] = await Promise.all([getDesignerWorkspaceData(), searchParams]);
  if (!data) redirect("/jasa-desain/login?next=%2Fjasa-desain%2Fdesainer%2Fkalender");
  if (!data.team) redirect("/jasa-desain/login?reason=staff-not-assigned");
  const period = getDesignPeriod(params.bulan);
  return <>
    {data.loadError && <p className="mb-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">Sebagian data kalender belum dapat dimuat: {data.loadError}</p>}
    <DesignerCalendar projects={data.projects} workWeekdays={data.workWeekdays} selectedMonth={period.key} />
  </>;
}
