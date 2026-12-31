import { NextResponse } from "next/server";

// Old web preview/revision endpoints intentionally retired; proofs and order references use separate routes.
function retired() {
  return NextResponse.json({ error: "Pengiriman desain, persetujuan dan diskusi revisi kini melalui WhatsApp." }, { status: 410, headers: { "Cache-Control": "no-store" } });
}
export async function GET() { return retired(); }
export async function POST() { return retired(); }
