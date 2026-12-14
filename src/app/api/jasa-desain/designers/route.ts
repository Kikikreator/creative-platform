import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const date = url.searchParams.get("date") ?? new Date().toISOString().slice(0,10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "Tanggal tidak valid." }, { status: 400 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_design_public_designers", { p_work_date: date });
  if (error) {
    console.error("Public designer directory error:", error.message);
    return NextResponse.json({ error: "Daftar desainer belum dapat dimuat." }, { status: 503 });
  }
  return NextResponse.json({ designers: data ?? [] }, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=120" } });
}
