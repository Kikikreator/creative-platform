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
    const { data, error } = await session.db.rpc("design_approve_revision_fee_v2", { p_project_id: session.projectId, p_revision_id: revisionId });
    if (error || !data) return NextResponse.json({ error: workflowError(error, "Invoice revisi belum dapat diterbitkan.") }, { status: 409 });
    const result = data as { invoiceId: string; invoiceNumber: string };
    revalidatePath("/jasa-desain/proyek", "layout");
    revalidatePath("/jasa-desain/admin/invoice");
    revalidatePath("/jasa-desain/desainer");
    return NextResponse.json({ success: true, ...result, message: `Biaya disetujui. Invoice ${result.invoiceNumber} tersedia pada menu Pembayaran.` });
  } catch (error) {
    console.error("Approve revision fee:", error);
    return NextResponse.json({ error: "Persetujuan biaya belum berhasil." }, { status: 500 });
  }
}
