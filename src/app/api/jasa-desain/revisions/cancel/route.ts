import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getDesignProjectSession, isUuid, workflowError } from "@/lib/jasa-desain/project-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const session = await getDesignProjectSession();
    if (!session) return NextResponse.json({ error: "Sesi proyek berakhir. Lacak pesanan kembali." }, { status: 401 });
    const { revisionId: rawId } = await request.json();
    const revisionId = String(rawId ?? "");
    if (!isUuid(revisionId)) return NextResponse.json({ error: "Data revisi tidak valid." }, { status: 400 });
    const { data, error } = await session.db.rpc("design_cancel_revision_v2", { p_project_id: session.projectId, p_revision_id: revisionId });
    if (error || !data) return NextResponse.json({ error: workflowError(error, "Pembatalan revisi belum berhasil.") }, { status: 409 });
    revalidatePath("/jasa-desain/proyek", "layout");
    revalidatePath("/jasa-desain/admin/invoice");
    revalidatePath("/jasa-desain/admin/hasil-desain");
    revalidatePath("/jasa-desain/desainer");
    return NextResponse.json({ success: true, message: "Revisi dibatalkan. Tagihan yang belum dibayar telah dibatalkan." });
  } catch (error) {
    console.error("Cancel revision:", error);
    return NextResponse.json({ error: "Pembatalan revisi belum berhasil." }, { status: 500 });
  }
}
