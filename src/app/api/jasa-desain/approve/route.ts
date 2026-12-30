import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getDesignProjectSession, workflowError } from "@/lib/jasa-desain/project-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const session = await getDesignProjectSession();
    if (!session) return NextResponse.json({ error: "Sesi proyek berakhir. Lacak pesanan kembali." }, { status: 401 });
    const { data, error } = await session.db.rpc("design_issue_final_v2", {
      p_project_id: session.projectId, p_approve_preview: true,
    });
    if (error || !data) return NextResponse.json({ error: workflowError(error, "Persetujuan desain belum berhasil. Hubungi admin jika kendala berlanjut.") }, { status: 409 });
    revalidatePath("/jasa-desain/proyek", "layout");
    revalidatePath("/jasa-desain/admin/invoice");
    revalidatePath("/jasa-desain/admin/proyek");
    revalidatePath("/jasa-desain/desainer");
    revalidatePath("/jasa-desain/desainer/pengiriman");
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Approve design:", error);
    return NextResponse.json({ error: "Persetujuan desain belum berhasil." }, { status: 500 });
  }
}
