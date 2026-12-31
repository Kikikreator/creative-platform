import type { ProjectPortalData, ProjectPortalInvoice, ProjectPortalEvent } from "./project-portal-data";

export const DUMMY_STAGES = [
  { id: "dp", label: "Uang muka" },
  { id: "review", label: "ACC via WA" },
  { id: "final", label: "DP · Pelunasan" },
  { id: "final-extra", label: "DP + revisi Rp25.000" },
  { id: "full-ready", label: "Full · Siap kirim" },
  { id: "full-extra", label: "Full + revisi Rp25.000" },
  { id: "completed", label: "Selesai" },
] as const;

export type DummyStage = typeof DUMMY_STAGES[number]["id"];

export function getDummyStage(value: unknown): DummyStage {
  return DUMMY_STAGES.find(stage => stage.id === value)?.id ?? "review";
}

export function withDummyStage(href: string, stage?: DummyStage) {
  // The real portal's URLs stay exactly the same.
  if (!stage) return href;
  const [path, search = ""] = href.split("?", 2);
  const params = new URLSearchParams(search);
  params.set("simulasi", stage);
  return `${path}?${params.toString()}`;
}

/**
 * Entirely fictional data for one project. No real project IDs, accounts,
 * payment instructions, storage access, Supabase calls or updates.
 */
export function createDummyPortalData(stage: DummyStage, now = new Date()): ProjectPortalData {
  const stamp = (offset: number) => {
    const day = new Date(now);
    day.setUTCDate(day.getUTCDate() + offset);
    return `${day.toISOString().slice(0, 10)}T03:00:00.000Z`;
  };
  const date = (offset: number) => stamp(offset).slice(0, 10);
  const paid = stage !== "dp";
  const final = ["final", "final-extra", "full-extra", "completed"].includes(stage);
  const full = stage === "full-ready" || stage === "full-extra";
  const acc = final || stage === "full-ready";
  const extra = stage === "final-extra" || stage === "full-extra" ? 25000 : 0;
  const completed = stage === "completed";
  const basePrice = 200000;
  const deposit = 100000;
  const initialAmount = full ? basePrice : deposit;
  const totalAmount = basePrice + extra;
  const projectCode = "DEMO-JASA-DESAIN";
  const invoice = (id: string, type: "dp" | "full" | "final", amount: number, isPaid: boolean, offset: number): ProjectPortalInvoice => ({
    id,
    invoice_number: type === "dp" ? "DEMO-INV-DP" : type === "full" ? "DEMO-INV-FULL" : "DEMO-INV-FINAL",
    revision_request_id: null,
    invoice_type: type,
    description: type === "dp" ? "Simulasi uang muka — bukan tagihan nyata" : type === "full" ? "Simulasi pembayaran penuh — bukan tagihan nyata" : "Simulasi pelunasan — bukan tagihan nyata",
    amount,
    status: isPaid ? "paid" : "unpaid",
    due_date: date(offset + 3),
    created_at: stamp(offset),
    updated_at: stamp(isPaid ? offset + 1 : offset),
    verified_at: isPaid ? stamp(offset + 1) : null,
    payment_reference: isPaid ? "DEMO" : null,
    payment_method: isPaid ? "Metode simulasi" : null,
  });
  const invoices = [invoice(full ? "dummy-full" : "dummy-dp", full ? "full" : "dp", initialAmount, paid, -8)];
  if (final) invoices.push(invoice("dummy-final", "final", totalAmount - initialAmount, completed, -1));
  const events: ProjectPortalEvent[] = [
    { id: "demo-created", event_type: "project_created", title: "Proyek pengujian dibuat", description: "Data simulasi untuk melihat portal klien.", event_date: stamp(-8) },
  ];
  if (paid) events.push(
    { id: "demo-paid", event_type: "payment_verified", title: "Pembayaran awal simulasi diverifikasi", description: `${full ? "DEMO-INV-FULL" : "DEMO-INV-DP"} · Pembayaran contoh.`, event_date: stamp(-7) },
    { id: "demo-progress", event_type: "progress_updated", title: "Progres diperbarui", description: "Contoh pengerjaan desain poster.", event_date: stamp(-6) },
  );
  if (acc) events.push({ id: "demo-approved", event_type: "design_approved", title: "ACC via WhatsApp dicatat admin", description: "Simulasi persetujuan melalui WhatsApp.", event_date: stamp(-1) });
  if (completed) events.push(
    { id: "demo-final-paid", event_type: "payment_verified", title: "Pelunasan simulasi diverifikasi", description: "DEMO-INV-FINAL · Pembayaran contoh.", event_date: stamp(0) },
    { id: "demo-handover", event_type: "project_completed", title: "Proyek selesai", description: "Simulasi penyerahan file final.", event_date: stamp(0) },
  );

  return {
    project: {
      id: "dummy-project",
      request_id: null,
      project_code: projectCode,
      customer_name: "Klien Pengujian",
      customer_city: null,
      whatsapp_number: "— (dummy)",
      service_name_snapshot: "Desain Poster",
      package_name_snapshot: "Paket Demo",
      output_summary_snapshot: "1 desain poster — contoh untuk pengujian",
      free_revision_count: 2,
      additional_revision_fee: 25000,
      total_amount: totalAmount,
      final_revision_fee: extra,
      final_revision_note: extra ? "Simulasi biaya perubahan tambahan yang disepakati via WhatsApp." : null,
      final_legacy_balance: 0,
      final_acc_confirmed_at: acc ? stamp(-1) : null,
      base_service_amount: basePrice,
      dp_percentage: 50,
      dp_amount: deposit,
      payment_plan: full ? "full" : "dp",
      amount_paid: completed ? totalAmount : paid ? initialAmount : 0,
      status: completed ? "completed" : stage === "full-ready" ? "waiting_final_delivery" : final ? "waiting_final_payment" : paid ? "waiting_customer_review" : "waiting_dp_payment",
      progress_percent: paid ? 100 : 0,
      start_date: paid ? date(-6) : null,
      target_completion_date: date(3),
      created_at: stamp(-8),
      completed_at: completed ? stamp(0) : null,
      assigned_designer_id: null,
    },
    invoices,
    events,
    revisions: [],
    files: [],
    designerName: paid ? "Desainer simulasi" : null,
    paymentMethods: [{
      id: "dummy-payment-method",
      name: "Metode simulasi",
      bank_name: null,
      account_name: null,
      account_number: null,
      qr_image_path: null,
      instructions: "Tidak ada rekening atau QRIS nyata. Jangan melakukan transfer.",
    }],
    allowFullPayment: true,
    billingLoadError: false,
    testimonialStatus: completed ? "pending" : null,
  };
}
