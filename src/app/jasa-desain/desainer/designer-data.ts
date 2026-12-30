import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getRevisionAccess, getRevisionInvoice, type RevisionBillingInvoice } from "@/lib/jasa-desain/revision-billing";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getFixedDesignerPreviewId } from "@/lib/jasa-desain/fixed-designer-preview";
import { getDesignAdminContext, getDesignDesignerContext } from "@/lib/jasa-desain/auth-server";

export type DesignerRevision = {
  id: string;
  revision_number: number;
  description: string;
  additional_fee: number;
  status: string;
  requested_at: string;
  attachment_paths?: string[];
  payment_status?: string | null;
};

/**
 * Deliberately excludes customer contact details, business identity, project
 * codes, and invoice references. A designer only needs the customer's name
 * and the actual design brief to perform the assigned work.
 */
export type DesignerProject = {
  id: string;
  customer_name: string;
  service_name_snapshot: string;
  package_name_snapshot: string;
  output_summary_snapshot: string;
  brief: Record<string, unknown>;
  revisions: DesignerRevision[];
  status: string;
  progress_percent: number;
  start_date: string | null;
  target_completion_date: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  free_revision_count: number;
  revisionAwaitingClientApproval: boolean;
  revisionPaymentPending: boolean;
};

export type DesignerTeam = {
  id: string;
  display_name: string;
  specialties: string[];
  max_concurrent_projects: number;
};

export async function getDesignerWorkspaceData() {
  const context = await getDesignDesignerContext();
  if (!context) return null;

  const { supabase, user } = context;
  const { data: team, error: teamError } = await supabase
    .from("design_team_members")
    .select("id,display_name,specialties,max_concurrent_projects")
    .eq("auth_user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (teamError || !team) {
    return {
      team: null as DesignerTeam | null,
      projects: [] as DesignerProject[],
      workWeekdays: [1, 2, 3, 4, 5],
      loadError: teamError?.message ?? "Akun ini belum terdaftar sebagai desainer aktif.",
    };
  }

  return loadTeamWorkspace(supabase, team as DesignerTeam);
}

export async function getDesignerPreviewWorkspaceData() {
  const context = await getDesignAdminContext();
  if (!context) return null;
  const teamId = await getFixedDesignerPreviewId(context.supabase);
  if (!teamId) return null;
  const { data: team, error } = await context.supabase.from("design_team_members")
    .select("id,display_name,specialties,max_concurrent_projects")
    .eq("id", teamId).maybeSingle();
  if (error || !team) return null;
  return loadTeamWorkspace(context.supabase, team as DesignerTeam);
}

async function loadTeamWorkspace(supabase: SupabaseClient, team: DesignerTeam) {
  const serviceDb = createServiceRoleClient();
  const [projectResult, settingsResult] = await Promise.all([
    supabase
      .from("design_orders")
      // Do not select customer phone, email, city, business name, project code,
      // or invoice fields into the designer browser session.
      .select("id,customer_name,service_name_snapshot,package_name_snapshot,output_summary_snapshot,brief,status,progress_percent,start_date,target_completion_date,created_at,updated_at,completed_at,free_revision_count")
      .eq("assigned_designer_id", team.id)
      .in("status", ["waiting_dp_payment", "scheduled", "in_progress", "waiting_customer_review", "revision", "waiting_final_payment", "waiting_final_delivery", "on_hold", "completed"])
      .order("start_date", { ascending: true }),
    serviceDb.from("design_service_settings").select("work_weekdays").eq("id", true).maybeSingle(),
  ]);

  const projectRows = projectResult.data ?? [];
  const projectIds = projectRows.map((project) => project.id);
  const { data: revisions, error: revisionError } = projectIds.length
    ? await supabase
        .from("design_revision_requests")
        .select("id,project_id,revision_number,description,additional_fee,status,requested_at,attachment_paths")
        .in("project_id", projectIds)
        .order("requested_at", { ascending: true })
    : { data: [], error: null };

  const invoiceResult = projectIds.length
    ? await serviceDb.from("design_invoices").select("project_id,revision_request_id,invoice_type,status,amount")
        .in("project_id", projectIds).eq("invoice_type", "revision").neq("status", "void")
    : { data: [], error: null };
  const invoiceMap = new Map<string, RevisionBillingInvoice[]>();
  for (const invoice of invoiceResult.data ?? []) {
    const list = invoiceMap.get(invoice.project_id) ?? [];
    list.push(invoice);
    invoiceMap.set(invoice.project_id, list);
  }
  const revisionMap = new Map<string, DesignerRevision[]>();
  (revisions ?? []).forEach((revision) => {
    const current = revisionMap.get(revision.project_id) ?? [];
    const invoice = getRevisionInvoice(revision.id, invoiceMap.get(revision.project_id) ?? []);
    current.push({ ...revision, payment_status: invoice?.status ?? null } as DesignerRevision);
    revisionMap.set(revision.project_id, current);
  });

  const projects = projectRows.map((project) => {
    const projectRevisions = revisionMap.get(project.id) ?? [];
    const access = getRevisionAccess(projectRevisions, invoiceMap.get(project.id) ?? [], Boolean(revisionError || invoiceResult.error));
    return {
      ...project,
      progress_percent: ["waiting_final_payment", "waiting_final_delivery", "completed"].includes(project.status)
        ? 100 : Math.max(0, Math.min(100, Number(project.progress_percent) || 0)),
      brief: (project.brief ?? {}) as Record<string, unknown>,
      revisions: projectRevisions,
      revisionAwaitingClientApproval: access.awaitingApproval,
      revisionPaymentPending: access.paymentPending,
    };
  }) as DesignerProject[];

  const configuredDays = settingsResult.data?.work_weekdays;
  const workWeekdays = Array.isArray(configuredDays)
    ? configuredDays.map(Number).filter((day: number) => Number.isInteger(day) && day >= 1 && day <= 7)
    : [1, 2, 3, 4, 5];

  return {
    team: team as DesignerTeam,
    projects,
    workWeekdays: workWeekdays.length ? workWeekdays : [1, 2, 3, 4, 5],
    loadError: [projectResult.error?.message, revisionError?.message, invoiceResult.error?.message, settingsResult.error?.message].filter(Boolean).join(" · "),
  };
}
