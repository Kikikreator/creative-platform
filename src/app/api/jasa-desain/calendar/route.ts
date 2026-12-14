import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getPublicScheduledProjects } from "@/lib/jasa-desain/public-schedule";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const month = url.searchParams.get("month") ?? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date()).slice(0, 7);
  const availabilityOnly = url.searchParams.get("view") === "availability";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return NextResponse.json({ error: "Bulan tidak valid." }, { status: 400 });

  const [year, monthNumber] = month.split("-").map(Number);
  const monthStart = `${month}-01`;
  const monthEnd = new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);

  try {
    const supabase = await createClient();
    const service = createServiceRoleClient();
    const [capacityResult, settingsResult, projectResult] = await Promise.all([
      supabase.rpc("get_design_public_calendar", { p_month: monthStart }),
      service.from("design_service_settings").select("work_weekdays").eq("id", true).maybeSingle(),
      availabilityOnly ? Promise.resolve(null) : getPublicScheduledProjects({ monthStart, monthEnd }),
    ]);

    if (capacityResult.error) {
      console.error("Public design calendar error:", capacityResult.error.message);
      return NextResponse.json({ error: "Jadwal belum dapat dimuat." }, { status: 503 });
    }

    if (projectResult?.error) console.error("Public calendar project/designer lookup error:", projectResult.error.message);
    const projects = projectResult?.projects ?? [];
    const configuredDays = settingsResult.data?.work_weekdays;
    const workWeekdays = Array.isArray(configuredDays)
      ? configuredDays.map(Number).filter((day: number) => Number.isInteger(day) && day >= 1 && day <= 7)
      : [1, 2, 3, 4, 5];

    const calendarData = {
      days: capacityResult.data ?? [],
      workWeekdays: workWeekdays.length ? workWeekdays : [1, 2, 3, 4, 5],
    };

    if (availabilityOnly) {
      return NextResponse.json(calendarData, {
        headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" },
      });
    }

    return NextResponse.json({
      ...calendarData,
      projects,
      scheduleError: projectResult?.error ? "schedule_unavailable" : null,
    }, { headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" } });
  } catch (error) {
    console.error("Public design calendar request failed:", error);
    return NextResponse.json({ error: "Jadwal belum dapat dimuat." }, { status: 503 });
  }
}
