import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { DESIGN_ADMIN } from "@/lib/jasa-desain/fixed-preview-routes";
import { getDesignPeriod } from "@/lib/jasa-desain/admin-period";
import { getDesignerPreviewWorkspaceData } from "@/app/jasa-desain/desainer/designer-data";
import DesignerWorkspace from "@/app/jasa-desain/desainer/designer-workspace";
import DesignerCalendar from "@/app/jasa-desain/desainer/designer-calendar";
import DesignerEarningsPanel from "@/app/jasa-desain/desainer/pendapatan/earnings-panel";
import { loadDesignerEarningsData } from "@/app/jasa-desain/desainer/pendapatan/earnings-data";

export const metadata = { title: "Mode Pengujian Desainer", robots: { index: false, follow: false } };
type Props = { params: Promise<{ teamId: string; section?: string[] }>; searchParams: Promise<{ bulan?: string; brief?: string }> };

export default async function DesignerPreviewPage({ params, searchParams }: Props) {
  await connection();
  const [{ teamId: target, section = [] }, query] = await Promise.all([params, searchParams]);
  if (target !== "kiki" || section.length > 1 || !["", "kalender", "pengiriman", "revisi", "pendapatan"].includes(section[0] ?? "")) notFound();
  const context = await getDesignAdminContext();
  if (!context) notFound();
  const data = await getDesignerPreviewWorkspaceData();
  if (!data?.team) return (
    <div className="max-w-lg rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
      <h1 className="font-semibold">Akun desainer Kiki belum terhubung</h1>
      <p className="mt-2">Jalankan SQL pengaturan akun pengujian tetap pada Supabase. Pastikan akun utama yang digunakan sesuai dan profil Kiki masih tersedia.</p>
      <Link href={DESIGN_ADMIN} className="mt-3 inline-block font-semibold underline">Kembali ke admin</Link>
    </div>
  );
  const teamId = data.team.id;
  const period = getDesignPeriod(query.bulan);
  const basePath = "/jasa-desain/admin/preview/desainer/kiki";
  const page = section[0] ?? "";
  return <>
    <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
      <span><strong>Mode pengujian · Desainer</strong> — {data.team.display_name} · Hanya lihat</span>
      <Link href={DESIGN_ADMIN} className="font-semibold underline">Kembali ke admin</Link>
    </div>
    {page === "pendapatan" ? <DesignerEarningsPanel key={teamId} {...await loadDesignerEarningsData(context.supabase, teamId, period)} readOnly/>
      : page === "kalender" ? <>
        {data.loadError && <p className="mb-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">Sebagian data kalender belum dapat dimuat: {data.loadError}</p>}
        <DesignerCalendar key={teamId} projects={data.projects} workWeekdays={data.workWeekdays} selectedMonth={period.key} basePath={basePath}/>
      </>
      : <DesignerWorkspace key={teamId + page} projects={data.projects} loadError={data.loadError} initialView={page === "pengiriman" ? "delivery" : page === "revisi" ? "revision" : "all"} initialProjectId={page === "" ? query.brief : undefined} monthKey={period.key} readOnly/>}
  </>;
}
