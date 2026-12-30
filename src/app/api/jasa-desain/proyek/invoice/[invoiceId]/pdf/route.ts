import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { DESIGN_PROJECT_SESSION_COOKIE, sha256 } from "@/lib/jasa-desain/security";
import { buildDesignInvoicePdf, designInvoicePdfFilename } from "@/lib/jasa-desain/invoice-pdf";

type RouteContext = { params: Promise<{ invoiceId: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: RouteContext) {
  const token = (await cookies()).get(DESIGN_PROJECT_SESSION_COOKIE)?.value;
  if (!token) return NextResponse.json({ error: "Akses portal proyek diperlukan." }, { status: 401 });

  const db = createServiceRoleClient();
  const { data: session } = await db
    .from("design_project_access_sessions")
    .select("project_id")
    .eq("token_hash", sha256(token))
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (!session) return NextResponse.json({ error: "Sesi portal proyek telah berakhir. Silakan masuk kembali." }, { status: 401 });

  const { invoiceId } = await params;
  const { data: invoice, error: invoiceError } = await db
    .from("design_invoices")
    .select("id,invoice_number,invoice_type,description,amount,status,due_date,created_at,project_id")
    .eq("id", invoiceId)
    .eq("project_id", session.project_id)
    .maybeSingle();
  if (invoiceError) return NextResponse.json({ error: "Data invoice belum dapat dimuat." }, { status: 500 });
  if (!invoice) return NextResponse.json({ error: "Invoice tidak ditemukan pada proyek ini." }, { status: 404 });

  const projectResult = await db.from("design_orders")
    .select("id,project_code,customer_name,whatsapp_number,customer_email,business_name,service_name_snapshot,package_name_snapshot,output_summary_snapshot,brief,total_amount,base_service_amount,dp_percentage,dp_amount,final_amount,amount_paid,created_at,start_date,target_completion_date")
    .eq("id", session.project_id)
    .maybeSingle();

  if (projectResult.error || !projectResult.data) {
    return NextResponse.json({ error: "Data proyek tidak ditemukan." }, { status: 404 });
  }
  try {
    const bytes = await buildDesignInvoicePdf({
      invoice,
      project: projectResult.data,
    });
    const filename = designInvoicePdfFilename(invoice, projectResult.data);
    const download = new URL(request.url).searchParams.get("download") === "1";
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("Customer design invoice PDF generation failed:", error);
    return NextResponse.json({ error: "PDF invoice belum dapat dibuat. Silakan coba kembali." }, { status: 500 });
  }
}
