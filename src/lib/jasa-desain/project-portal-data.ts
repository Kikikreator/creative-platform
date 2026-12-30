import { cache } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { DESIGN_PROJECT_SESSION_COOKIE, sha256 } from "@/lib/jasa-desain/security";

export type ProjectPortalProject = {
  id: string;
  request_id: string | null;
  project_code: string;
  customer_name: string;
  customer_city: string | null;
  whatsapp_number: string;
  service_name_snapshot: string;
  package_name_snapshot: string;
  output_summary_snapshot: string;
  free_revision_count: number;
  additional_revision_fee: number;
  total_amount: number;
  base_service_amount: number | null;
  dp_percentage: number;
  dp_amount: number;
  payment_plan: "dp" | "full";
  amount_paid: number;
  status: string;
  progress_percent: number;
  start_date: string | null;
  target_completion_date: string | null;
  created_at: string;
  completed_at: string | null;
  assigned_designer_id: string | null;
};

export type ProjectPortalInvoice = {
  id: string;
  invoice_number: string;
  revision_request_id: string | null;
  invoice_type: string;
  description: string;
  amount: number;
  status: string;
  due_date: string | null;
  created_at: string;
  updated_at: string;
  verified_at: string | null;
  payment_reference: string | null;
  payment_method: string | null;
};

export type ProjectPortalEvent = {
  id: string;
  event_type: string;
  title: string;
  description: string;
  event_date: string;
};

export type ProjectPortalRevision = {
  id: string;
  revision_number: number;
  description: string;
  additional_fee: number;
  status: string;
  requested_at: string;
  completed_at: string | null;
  attachment_paths: string[] | null;
};

export type ProjectPortalFile = {
  id: string;
  fileCategory: string;
  fileName: string;
  fileSize: number;
  createdAt: string;
  url: string | null;
};

export type ProjectPortalPaymentMethod = {
  id: string;
  name: string;
  bank_name: string | null;
  account_name: string | null;
  account_number: string | null;
  qr_image_path: string | null;
  instructions: string | null;
};

export type ProjectPortalData = {
  project: ProjectPortalProject;
  invoices: ProjectPortalInvoice[];
  events: ProjectPortalEvent[];
  revisions: ProjectPortalRevision[];
  files: ProjectPortalFile[];
  designerName: string | null;
  paymentMethods: ProjectPortalPaymentMethod[];
  allowFullPayment: boolean;
  billingLoadError: boolean;
  testimonialStatus: "pending" | "published" | "rejected" | null;
};

function getPaymentMethodQrUrl(rawValue: string | null) {
  const rawPath = String(rawValue ?? "").trim();
  if (!rawPath) return null;

  try {
    const url = new URL(rawPath);
    return ["http:", "https:"].includes(url.protocol) ? url.toString() : null;
  } catch {
    const objectPath = rawPath.replace(/^\/+/, "").replace(/^payment-methods\//, "");
    if (!objectPath) return null;
    return objectPath;
  }
}

export const getProjectPortalData = cache(async (): Promise<ProjectPortalData> => {
  await connection();

  const token = (await cookies()).get(DESIGN_PROJECT_SESSION_COOKIE)?.value;
  if (!token) redirect("/jasa-desain/lacak?expired=1");

  const db = createServiceRoleClient();
  const { data: session, error: sessionError } = await db
    .from("design_project_access_sessions")
    .select("id,project_id,expires_at")
    .eq("token_hash", sha256(token))
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (sessionError || !session) redirect("/jasa-desain/lacak?expired=1");

  const [projectResult, invoiceResult, eventResult, revisionResult, fileResult, paymentMethodsResult, settingsResult, testimonialResult] = await Promise.all([
    db.from("design_orders")
      .select("id,request_id,project_code,customer_name,whatsapp_number,service_name_snapshot,package_name_snapshot,output_summary_snapshot,free_revision_count,additional_revision_fee,total_amount,base_service_amount,dp_percentage,dp_amount,payment_plan,amount_paid,status,progress_percent,start_date,target_completion_date,created_at,completed_at,assigned_designer_id")
      .eq("id", session.project_id)
      .maybeSingle(),
    db.from("design_invoices")
      .select("id,invoice_number,revision_request_id,invoice_type,description,amount,status,due_date,created_at,updated_at,verified_at,payment_reference,payment_method")
      .eq("project_id", session.project_id)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
    db.from("design_project_events")
      .select("id,event_type,title,description,event_date")
      .eq("project_id", session.project_id)
      .eq("visible_to_customer", true)
      .order("event_date", { ascending: true })
      .order("id", { ascending: true }),
    db.from("design_revision_requests")
      .select("id,revision_number,description,additional_fee,status,requested_at,completed_at,attachment_paths")
      .eq("project_id", session.project_id)
      .order("requested_at", { ascending: true })
      .order("id", { ascending: true }),
    db.from("design_project_files")
      .select("id,file_category,file_name,storage_path,mime_type,file_size,created_at")
      .eq("project_id", session.project_id)
      .eq("visible_to_customer", true)
      .eq("file_category", "preview")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
    db.from("design_payment_methods")
      .select("id,name,bank_name,account_name,account_number,qr_image_path,instructions")
      .eq("is_active", true)
      .order("position", { ascending: true })
      .order("id", { ascending: true })
      .limit(30),
    db.from("design_service_settings").select("allow_full_payment").eq("id", true).maybeSingle(),
    db.from("design_testimonials").select("status").eq("project_id", session.project_id).maybeSingle(),
  ]);

  if (projectResult.error || !projectResult.data) {
    console.error("Project portal project load failed:", projectResult.error?.message ?? "Project not found");
    redirect("/jasa-desain/lacak?expired=1");
  }

  const project = projectResult.data;
  const requestResult = project.request_id
    ? await db.from("design_order_requests").select("customer_city").eq("id", project.request_id).maybeSingle()
    : { data: null, error: null };
  if (requestResult.error) console.error("Project portal customer city load failed:", requestResult.error.message);
  const designerResult = project.assigned_designer_id
    ? await db.from("design_team_members").select("display_name").eq("id", project.assigned_designer_id).maybeSingle()
    : { data: null };

  const files = await Promise.all((fileResult.data ?? []).map(async (file) => {
    const { data: signed } = await db.storage
      .from("design-project-private")
      .createSignedUrl(file.storage_path, 60 * 60);
    return {
      id: file.id,
      fileCategory: file.file_category,
      fileName: file.file_name,
      fileSize: Number(file.file_size ?? 0),
      createdAt: file.created_at,
      url: signed?.signedUrl ?? null,
    };
  }));

  const paymentMethods = (paymentMethodsResult.data ?? []).map((method) => {
    const qrPath = getPaymentMethodQrUrl(method.qr_image_path);
    let qrImagePath: string | null = null;
    if (qrPath) {
      if (/^https?:\/\//i.test(qrPath)) {
        qrImagePath = qrPath;
      } else {
        qrImagePath = db.storage.from("payment-methods").getPublicUrl(qrPath).data.publicUrl;
      }
    }
    return { ...method, qr_image_path: qrImagePath };
  });

  if (invoiceResult.error) console.error("Project portal invoice load failed:", invoiceResult.error.message);
  if (eventResult.error) console.error("Project portal event load failed:", eventResult.error.message);
  if (revisionResult.error) console.error("Project portal revision load failed:", revisionResult.error.message);
  if (fileResult.error) console.error("Project portal file load failed:", fileResult.error.message);
  if (paymentMethodsResult.error) console.error("Project portal payment method load failed:", paymentMethodsResult.error.message);

  return {
    project: { ...project, customer_city: requestResult.data?.customer_city ?? null } as ProjectPortalProject,
    invoices: (invoiceResult.data ?? []) as ProjectPortalInvoice[],
    events: (eventResult.data ?? []) as ProjectPortalEvent[],
    revisions: (revisionResult.data ?? []) as ProjectPortalRevision[],
    files,
    designerName: designerResult.data?.display_name ?? null,
    paymentMethods,
    billingLoadError: Boolean(invoiceResult.error || revisionResult.error),
    allowFullPayment: settingsResult.data?.allow_full_payment ?? true,
    testimonialStatus: testimonialResult.data?.status ?? null,
  };
});
