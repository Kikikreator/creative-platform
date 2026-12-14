export type PublicDashboardSummary = {
  active_service_count: number;
  available_designer_count: number;
  active_public_project_count: number;
  next_available_date: string | null;
};

export type PublicDesignActivity = {
  customer_name: string;
  service_name: string;
  designer_name: string;
  estimated_days: number;
  start_date: string | null;
  target_completion_date: string | null;
  status_label: string;
};

export function formatPublicDate(value: string | null | undefined, options?: Intl.DateTimeFormatOptions) {
  if (!value) return "Belum tersedia";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "Belum tersedia";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...options,
  }).format(date);
}
