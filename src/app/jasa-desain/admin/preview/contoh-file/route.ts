import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!await getDesignAdminContext()) return new Response("Tidak diizinkan.", { status: 403 });
  return new Response("Preview desain kini disampaikan melalui WhatsApp.", { status: 410, headers: { "Cache-Control": "no-store" } });
}
