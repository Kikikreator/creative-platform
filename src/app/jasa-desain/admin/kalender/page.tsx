import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import CalendarCapacityForm from "./capacity-form";

export const metadata = { title: "Kapasitas Kalender | Admin Kiki Kreator" };

export default async function AdminDesignCalendarPage() {
  await connection();
  const context = await getDesignAdminContext();
  if (!context) redirect("/jasa-desain/login?next=%2Fjasa-desain%2Fadmin%2Fkalender");
  const supabase = context.supabase;
  const todayJakarta = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const [{ data }, { data: settings }] = await Promise.all([
    supabase.from("design_calendar_capacity").select("work_date,total_slots,note_internal").gte("work_date", todayJakarta).order("work_date").limit(180),
    supabase.from("design_service_settings").select("work_weekdays").eq("id", true).maybeSingle(),
  ]);
  return <CalendarCapacityForm rows={data ?? []} workWeekdays={(settings?.work_weekdays ?? [1,2,3,4,5]).map(Number)}/>;
}
