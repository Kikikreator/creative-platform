import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  return NextResponse.json(
    { error: "Konfirmasi pengiriman file final hanya dapat dilakukan oleh admin Jasa Desain setelah file dikirim melalui WhatsApp." },
    { status: 403, headers: { "Cache-Control": "no-store" } },
  );
}
