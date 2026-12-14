import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { getDesignPeriod } from "@/lib/jasa-desain/admin-period";
import OrderRequestManager from "./request-manager";

export const metadata = { title: "Pesanan Jasa Desain | Admin Kiki Kreator" };
type Props = { searchParams: Promise<{ bulan?: string }> };

export default async function AdminDesignOrdersPage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const period = getDesignPeriod(params.bulan);
  const context = await getDesignAdminContext();
  if (!context) redirect("/jasa-desain/login?next=%2Fjasa-desain%2Fadmin%2Fpesanan");
  const supabase = context.supabase;

  const pendingQuery = supabase.from("design_order_requests").select("*")
    .in("status", ["submitted", "reviewed", "accepted"])
    .order("created_at", { ascending: false }).limit(1000);
  const convertedQuery = supabase.from("design_order_requests").select("*")
    .eq("status", "converted")
    .order("created_at", { ascending: false }).limit(2000);

  const [pendingResult, convertedResult, designersResult, ordersResult, invoicesResult, settingsResult] = await Promise.all([
    pendingQuery,
    convertedQuery,
    supabase.from("design_team_members").select("id,display_name,email,specialties,is_active,invitation_status").order("display_name"),
    supabase.from("design_orders").select("id,request_id,project_code,status,total_amount,amount_paid,assigned_designer_id,start_date,target_completion_date,completed_at"),
    supabase.from("design_invoices").select("id,project_id,invoice_number,invoice_type,status,amount,due_date,created_at"),
    supabase.from("design_service_settings").select("dp_percentage").eq("id", true).maybeSingle(),
  ]);

  const orderMap = new Map((ordersResult.data ?? []).map((order) => [order.request_id, order]));
  const rawRequests = [...(pendingResult.data ?? []), ...(convertedResult.data ?? [])]
    .filter((request) => {
      if (request.status !== "converted" || !period.from || !period.to) return true;
      const order = orderMap.get(request.id);
      const monthOf = (value: string | null | undefined) => {
        if (!value) return "";
        if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 7);
        return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" }).format(new Date(value));
      };
      if (order?.status === "completed") return monthOf(order.completed_at || request.created_at) === period.key;
      const startMonth = monthOf(order?.start_date || request.created_at);
      const endMonth = monthOf(order?.target_completion_date || order?.start_date || request.created_at);
      return Boolean(startMonth && endMonth && startMonth <= period.key && endMonth >= period.key);
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const designerMap = new Map((designersResult.data ?? []).map((designer) => [designer.id, designer]));
  const selectableDesigners = (designersResult.data ?? []).filter((designer) => designer.is_active && designer.invitation_status === "accepted");
  type InvoiceStatusRow = { id: string; project_id: string; invoice_number: string; invoice_type: string; status: string; amount: number; due_date: string | null; created_at: string };
  const invoiceMap = new Map<string, InvoiceStatusRow[]>();
  (invoicesResult.data ?? []).forEach((invoice) => {
    const current = invoiceMap.get(invoice.project_id) ?? [];
    invoiceMap.set(invoice.project_id, [...current, invoice as InvoiceStatusRow]);
  });

  const requests = rawRequests.map((request) => {
    const order = orderMap.get(request.id);
    const invoices = order ? invoiceMap.get(order.id) ?? [] : [];
    const initial = invoices.find((invoice) => ["dp", "full"].includes(invoice.invoice_type));
    const final = invoices.find((invoice) => invoice.invoice_type === "final");
    let paymentStatus: string | null = null;

    if (order) {
      if (order.status === "cancelled") paymentStatus = "Dibatalkan";
      else if (Number(order.amount_paid) >= Number(order.total_amount) || ["waiting_final_delivery", "completed"].includes(order.status)) paymentStatus = "Lunas";
      else if (final?.status === "proof_submitted") paymentStatus = "Menunggu verifikasi pelunasan";
      else if (final?.status === "rejected") paymentStatus = "Bukti pelunasan ditolak";
      else if (initial?.status === "proof_submitted") paymentStatus = initial.invoice_type === "full" ? "Menunggu verifikasi pembayaran penuh" : "Menunggu verifikasi DP";
      else if (initial?.status === "rejected") paymentStatus = initial.invoice_type === "full" ? "Bukti pembayaran penuh ditolak" : "Bukti DP ditolak";
      else if (initial?.status === "paid") paymentStatus = initial.invoice_type === "full" ? "Pembayaran penuh terverifikasi" : "DP terverifikasi";
      else paymentStatus = "Menunggu pembayaran awal";
    }

    return {
      ...request,
      payment_status: paymentStatus,
      project_code: order?.project_code ?? null,
      project_status: order?.status ?? null,
      total_amount: order?.total_amount ?? null,
      amount_paid: order?.amount_paid ?? null,
      assigned_designer_name: order?.assigned_designer_id ? designerMap.get(order.assigned_designer_id)?.display_name ?? null : null,
      assigned_designer_email: order?.assigned_designer_id ? designerMap.get(order.assigned_designer_id)?.email ?? null : null,
      invoice_id: initial?.id ?? null,
      invoice_number: initial?.invoice_number ?? null,
      initial_amount: initial?.amount ?? null,
      initial_invoice_type: initial?.invoice_type ?? null,
      dp_due_date: initial?.due_date ?? null,
    };
  });

  const pendingCount = (pendingResult.data ?? []).length;
  const dpPercentage = Number(settingsResult.data?.dp_percentage ?? 50);

  return (
    <div className="w-full space-y-5 text-[#17211A]">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-bold tracking-tight">Permintaan pesanan</h1><p className="mt-1 text-[13px] text-[#68766A]">Antrian yang belum ditangani selalu ditampilkan. Riwayat proyek mengikuti periode {period.label}.</p></div>
        <div className="rounded-lg border border-[#E5ECE5] bg-white px-4 py-3 text-right"><strong className="block text-xl font-bold text-[#087D17]">{pendingCount}</strong><span className="text-[11px] text-[#718073]">perlu ditinjau</span></div>
      </header>
      {pendingResult.error || convertedResult.error || ordersResult.error || invoicesResult.error
        ? <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-[12px] text-red-700">Data pesanan belum dapat dimuat: {[pendingResult.error?.message,convertedResult.error?.message,ordersResult.error?.message,invoicesResult.error?.message].filter(Boolean).join(" · ")}</div>
        : <OrderRequestManager requests={requests} designers={selectableDesigners} dpPercentage={dpPercentage} pendingCount={pendingCount}/>}
    </div>
  );
}
