import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { getDesignPeriod } from "@/lib/jasa-desain/admin-period";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import DesignWorkspace from "./design-workspace";

export const metadata = { title: "Hasil Desain & Revisi | Admin Kiki Kreator" };

type Props = { searchParams: Promise<{ bulan?: string; tab?: string | string[] }> };

type FileRow = {
  id: string;
  project_id: string;
  file_category: "preview" | "final";
  file_name: string;
  storage_path: string;
  mime_type: string;
  file_size: number;
  visible_to_customer: boolean;
  created_at: string;
};

type RevisionRow = {
  id: string;
  project_id: string;
  revision_number: number;
  description: string;
  additional_fee: number;
  status: string;
  requested_at: string;
  attachment_paths: string[] | null;
};

type ProjectRow = {
  id: string;
  project_code: string;
  customer_name: string;
  service_name_snapshot: string;
  status: string;
  progress_percent: number;
  assigned_designer_id: string | null;
};

export default async function AdminDesignFilesPage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const period = getDesignPeriod(params.bulan);
  const requestedTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const initialTab = requestedTab === "revisi" ? "revisions" : "results";
  const context = await getDesignAdminContext();
  if (!context) redirect("/jasa-desain/login?next=%2Fjasa-desain%2Fadmin%2Fhasil-desain");

  const db = createServiceRoleClient();
  let fileQuery = db.from("design_project_files")
    .select("id,project_id,file_category,file_name,storage_path,mime_type,file_size,visible_to_customer,created_at")
    .in("file_category", ["preview", "final"])
    .order("created_at", { ascending: false })
    .limit(1000);
  let revisionQuery = db.from("design_revision_requests")
    .select("id,project_id,revision_number,description,additional_fee,status,requested_at,attachment_paths")
    .order("requested_at", { ascending: false })
    .limit(1000);

  if (period.from && period.to) {
    fileQuery = fileQuery.gte("created_at", period.from).lt("created_at", period.to);
    revisionQuery = revisionQuery.gte("requested_at", period.from).lt("requested_at", period.to);
  }

  const [filesResult, revisionsResult] = await Promise.all([fileQuery, revisionQuery]);
  const files = (filesResult.data ?? []) as FileRow[];
  const revisions = (revisionsResult.data ?? []) as RevisionRow[];
  const projectIds = [...new Set([...files.map((file) => file.project_id), ...revisions.map((revision) => revision.project_id)])];

  const { data: projectRows, error: projectError } = projectIds.length
    ? await db.from("design_orders")
      .select("id,project_code,customer_name,service_name_snapshot,status,progress_percent,assigned_designer_id")
      .in("id", projectIds)
    : { data: [] as ProjectRow[], error: null };

  const invoiceResult = revisions.length ? await db.from("design_invoices")
    .select("revision_request_id,status").eq("invoice_type","revision").neq("status","void")
    .in("revision_request_id",revisions.map(item => item.id)) : {data:[],error:null};
  const paymentStatusMap = new Map<string, string>((invoiceResult.data ?? []).map(item => [String(item.revision_request_id), String(item.status)]));
  const projects = (projectRows ?? []) as ProjectRow[];
  const designerIds = [...new Set(projects.map((project) => project.assigned_designer_id).filter((id): id is string => Boolean(id)))];
  const { data: designerRows } = designerIds.length
    ? await db.from("design_team_members").select("id,display_name").in("id", designerIds)
    : { data: [] as { id: string; display_name: string }[] };
  const designerMap = new Map((designerRows ?? []).map((designer) => [designer.id, designer.display_name]));

  const signedFiles = await Promise.all(files.map(async (file) => {
    const { data: signed } = await db.storage.from("design-project-private").createSignedUrl(file.storage_path, 15 * 60);
    return { ...file, url: signed?.signedUrl ?? null };
  }));

  const rows = projects.map((project) => ({
    ...project,
    designer_name: project.assigned_designer_id ? designerMap.get(project.assigned_designer_id) ?? null : null,
    files: signedFiles.filter((file) => file.project_id === project.id),
    revisions: revisions.filter((revision) => revision.project_id === project.id).map(revision => ({...revision,payment_status:paymentStatusMap.get(revision.id) ?? null})),
  })).filter((project) => project.files.length > 0 || project.revisions.length > 0);

  const loadError = [filesResult.error?.message, revisionsResult.error?.message, projectError?.message,invoiceResult.error?.message].filter(Boolean).join(" · ");

  return <DesignWorkspace projects={rows} initialTab={initialTab} periodLabel={period.label} loadError={loadError || null} />;
}
