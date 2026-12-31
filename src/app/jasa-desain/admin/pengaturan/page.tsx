import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import DesignSettingsForm from "./settings-form";
import type { PaymentMethod } from "./payment-method-manager";

export const metadata = { title: "Pengaturan Jasa Desain | Admin Kiki Kreator" };

export default async function DesignSettingsPage() {
  await connection();
  const context = await getDesignAdminContext();
  if (!context) redirect("/jasa-desain/login?next=%2Fjasa-desain%2Fadmin%2Fpengaturan");

  const settingsResult = await context.supabase.from("design_service_settings")
    .select("dp_percentage,allow_full_payment,public_calendar_days,platform_share_percentage,designer_share_percentage,work_weekdays,accepting_orders")
    .eq("id", true).maybeSingle();

  let paymentMethods: PaymentMethod[] = [];
  let paymentMethodsError = "";
  try {
    const service = createServiceRoleClient();
    const result = await service.from("design_payment_methods")
      .select("id,name,bank_name,account_name,account_number,qr_image_path,instructions,updated_at")
      .eq("is_active", true)
      .order("position", { ascending: true })
      .limit(30);
    paymentMethods = (result.data ?? []).map((method) => {
      // Resolve the existing QR just as the client portal does. Keep the
      // original path intact in storage; this URL is only for the preview.
      const rawPath = String(method.qr_image_path ?? "").trim();
      let qrPreviewUrl: string | null = null;
      if (rawPath) {
        try {
          const url = new URL(rawPath);
          if (["http:", "https:"].includes(url.protocol)) qrPreviewUrl = url.toString();
        } catch {
          const path = rawPath.replace(/^\/+/, "").replace(/^payment-methods\//, "");
          if (path) qrPreviewUrl = service.storage.from("payment-methods").getPublicUrl(path).data.publicUrl;
        }
      }
      return { ...method, qr_preview_url: qrPreviewUrl };
    });
    paymentMethodsError = result.error?.message ?? "";
  } catch (error) {
    paymentMethodsError = error instanceof Error ? error.message : "Metode pembayaran belum dapat dibaca.";
  }

  const data = settingsResult.data;
  return (
    <div className="mx-auto w-full max-w-4xl text-[#17211A]">
      <h1 className="text-2xl font-bold tracking-tight">Pengaturan layanan</h1>
      <DesignSettingsForm
        dpPercentage={Number(data?.dp_percentage ?? 50)}
        allowFullPayment={data?.allow_full_payment ?? true}
        calendarDays={Number(data?.public_calendar_days ?? 60)}
        platformSharePercentage={Number(data?.platform_share_percentage ?? 30)}
        designerSharePercentage={Number(data?.designer_share_percentage ?? 70)}
        workWeekdays={(data?.work_weekdays ?? [1,2,3,4,5]).map(Number)}
        acceptingOrders={data?.accepting_orders ?? true}
        paymentMethods={paymentMethods}
      />
      {settingsResult.error && <p className="mt-3 text-[12px] text-red-600">{settingsResult.error.message}</p>}
      {paymentMethodsError && <p className="mt-3 text-[12px] text-[#9A6A1B]">Data metode pembayaran utama belum dapat dibaca. {paymentMethodsError}</p>}
    </div>
  );
}
