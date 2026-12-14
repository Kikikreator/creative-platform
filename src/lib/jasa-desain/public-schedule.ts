import { createServiceRoleClient } from "@/lib/supabase/service-role";

/** Status proyek yang masih aktif dan boleh muncul pada jadwal publik. */
export const PUBLIC_DESIGN_ACTIVE_STATUSES = [
  "waiting_dp_payment",
  "scheduled",
  "in_progress",
  "waiting_customer_review",
  "revision",
  "waiting_final_payment",
  "waiting_final_delivery",
  "on_hold",
] as const;

export type PublicScheduledProject = {
  customer_name: string;
  service_name: string;
  designer_name: string;
  estimated_days: number;
  start_date: string;
  target_completion_date: string;
  status_label: string;
};

type PublicScheduleOptions = {
  monthStart?: string;
  monthEnd?: string;
  limit?: number;
};

function publicStatusLabel(status: string) {
  switch (status) {
    case "waiting_dp_payment":
    case "scheduled":
      return "Terjadwal";
    case "in_progress":
      return "Dalam proses";
    case "waiting_customer_review":
      return "Menunggu pemeriksaan";
    case "revision":
      return "Revisi";
    case "waiting_final_payment":
    case "waiting_final_delivery":
      return "Tahap akhir";
    case "on_hold":
      return "Ditunda";
    default:
      return "Dalam proses";
  }
}

/**
 * Satu sumber data untuk kalender umum dan Aktivitas Desain di beranda.
 * Identitas klien hanya diambil untuk pesanan yang menyetujui publikasi.
 * Data sensitif seperti WhatsApp, email, brief, kode proyek, dan invoice
 * tidak pernah dipilih atau dikirim ke komponen publik.
 */
export async function getPublicScheduledProjects(options: PublicScheduleOptions = {}) {
  const service = createServiceRoleClient();
  let query = service
    .from("design_orders")
    .select(
      "customer_name,service_name_snapshot,estimated_days_snapshot,start_date,target_completion_date,status,assigned_designer_id",
      { count: "exact" },
    )
    .eq("public_calendar_opt_in", true)
    .in("status", [...PUBLIC_DESIGN_ACTIVE_STATUSES])
    .not("assigned_designer_id", "is", null)
    .not("start_date", "is", null)
    .not("target_completion_date", "is", null)
    .order("start_date", { ascending: true });

  if (options.monthStart && options.monthEnd) {
    query = query
      .lte("start_date", options.monthEnd)
      .gte("target_completion_date", options.monthStart);
  }

  if (typeof options.limit === "number") {
    query = query.limit(Math.max(1, Math.min(Math.floor(options.limit), 1000)));
  }

  const { data, error, count } = await query;
  if (error) return { projects: [] as PublicScheduledProject[], count: 0, error };

  const rows = data ?? [];
  const designerIds = [...new Set(
    rows
      .map((project) => project.assigned_designer_id)
      .filter((id): id is string => Boolean(id)),
  )];

  const designerResult = designerIds.length
    ? await service
        .from("design_team_members")
        .select("id,display_name")
        .in("id", designerIds)
        .eq("is_active", true)
        .eq("is_public", true)
    : { data: [], error: null };

  const designerNames = new Map(
    (designerResult.data ?? []).map((designer) => [designer.id, designer.display_name]),
  );

  const projects: PublicScheduledProject[] = rows.map((project) => ({
    customer_name: project.customer_name || "Klien",
    service_name: project.service_name_snapshot || "Layanan desain",
    designer_name: project.assigned_designer_id
      ? designerNames.get(project.assigned_designer_id) ?? "Tim desain"
      : "Tim desain",
    estimated_days: Math.max(0, Number(project.estimated_days_snapshot ?? 0)),
    start_date: project.start_date,
    target_completion_date: project.target_completion_date,
    status_label: publicStatusLabel(project.status),
  }));

  return {
    projects,
    count: count ?? rows.length,
    error: designerResult.error,
  };
}
