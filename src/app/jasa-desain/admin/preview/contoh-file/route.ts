import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!await getDesignAdminContext()) return new Response("Tidak diizinkan.", { status: 403 });
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([420, 560]);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  page.drawRectangle({ x: 0, y: 0, width: 420, height: 560, color: rgb(0.93, 0.96, 0.93) });
  page.drawRectangle({ x: 24, y: 24, width: 372, height: 512, color: rgb(1, 1, 1) });
  page.drawText("KIKI KREATOR", { x: 48, y: 484, size: 14, font: bold, color: rgb(0.1, 0.35, 0.15) });
  page.drawText("Contoh desain", { x: 48, y: 380, size: 30, font: bold, color: rgb(0.12, 0.2, 0.14) });
  page.drawText("PROYEK DUMMY", { x: 48, y: 345, size: 14, font: regular });
  page.drawRectangle({ x: 48, y: 148, width: 324, height: 155, color: rgb(0.19, 0.55, 0.28) });
  page.drawText("SIMULASI", { x: 75, y: 216, size: 28, font: bold, color: rgb(1, 1, 1) });
  page.drawText("Bukan file milik pelanggan asli.", { x: 48, y: 84, size: 12, font: regular });
  const bytes = await pdf.save();
  return new Response(new Uint8Array(bytes), { headers: {
    "Content-Type": "application/pdf",
    "Content-Disposition": 'inline; filename="preview-desain-dummy.pdf"',
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
