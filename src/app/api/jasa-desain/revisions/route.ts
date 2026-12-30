import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getDesignProjectSession, workflowError } from "@/lib/jasa-desain/project-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function cleanLinks(value: unknown) {
  if (!Array.isArray(value)) return [] as string[];
  return value.slice(0, 5).flatMap((item) => {
    if (typeof item !== "string" || item.length > 2000) return [];
    try { const url = new URL(item.trim()); return ["https:", "http:"].includes(url.protocol) ? [url.toString()] : []; }
    catch { return []; }
  });
}

export async function POST(request: Request) {
  try {
    const session = await getDesignProjectSession();
    if (!session) return NextResponse.json({ error: "Sesi proyek berakhir. Lacak pesanan kembali." }, { status: 401 });
    const body = await request.json();
    const description = String(body.description ?? "").trim().slice(0, 3000);
    if (description.length < 8) return NextResponse.json({ error: "Jelaskan perubahan yang diminta minimal 8 karakter." }, { status: 400 });
    const { data, error } = await session.db.rpc("design_submit_revision_v2", {
      p_project_id: session.projectId, p_description: description, p_links: cleanLinks(body.attachmentLinks),
    });
    if (error || !data) return NextResponse.json({ error: workflowError(error, "Pengajuan revisi belum dapat disimpan. Hubungi admin jika kendala berlanjut.") }, { status: 409 });
    revalidatePath("/jasa-desain/proyek", "layout");
    revalidatePath("/jasa-desain/desainer");
    revalidatePath("/jasa-desain/admin/hasil-desain");
    const result = data as { revisionId: string; revisionNumber: number; fee: number };
    return NextResponse.json({ success: true, ...result, message: result.fee > 0 ? "Pengajuan diterima. Setujui biaya revisi untuk menerbitkan invoice." : "Pengajuan revisi berhasil dikirim." }, { status: 201 });
  } catch (error) {
    console.error("Design revision request error:", error);
    return NextResponse.json({ error: "Terjadi kendala saat mengirim revisi." }, { status: 500 });
  }
}
