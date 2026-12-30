import { NextResponse } from "next/server";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { buildDesignInvoicePdf, designInvoicePdfFilename } from "@/lib/jasa-desain/invoice-pdf";

type RouteContext = { params: Promise<{ invoiceId: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: RouteContext) {
  const context = await getDesignAdminContext();
  if (!context) return NextResponse.json({ error: "Login admin diperlukan." }, { status: 401 });

  const { invoiceId } = await params;
  const { data: invoice, error: invoiceError } = await context.supabase
    .from("design_invoices")
    .select("id,invoice_number,invoice_type,description,amount,status,due_date,created_at,project_id")
    .eq("id", invoiceId)
    .maybeSingle();

  if (invoiceError) return NextResponse.json({ error: "Data invoice belum dapat dimuat." }, { status: 500 });
  if (!invoice) return NextResponse.json({ error: "Invoice tidak ditemukan." }, { status: 404 });

  const projectResult = await context.supabase
    .from("design_orders")
    .select("id,project_code,customer_name,whatsapp_number,customer_email,business_name,service_name_snapshot,package_name_snapshot,output_summary_snapshot,brief,total_amount,base_service_amount,dp_percentage,dp_amount,final_amount,amount_paid,created_at,start_date,target_completion_date")
    .eq("id", invoice.project_id)
    .maybeSingle();

  if (projectResult.error || !projectResult.data) {
    return NextResponse.json({ error: "Data proyek untuk invoice tidak ditemukan." }, { status: 404 });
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
    console.error("Design invoice PDF generation failed:", error);
    return NextResponse.json({ error: "PDF invoice belum dapat dibuat. Silakan coba kembali." }, { status: 500 });
  }
}
