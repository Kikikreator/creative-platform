import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import OrderRequestForm from "./order-request-form";
import type { DesignPackage, DesignService } from "../catalog-data";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Form Pemesanan Jasa Desain | Kiki Kreator",
  description: "Kirim brief desain kepada tim Kiki Kreator.",
};

type Props = { searchParams: Promise<{ service?: string; package?: string; mode?: string }> };

export default async function DesignOrderPage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  // Keep old custom-quotation links valid, while using the dedicated page.
  if (params.mode === "custom") {
    redirect(params.service
      ? `/jasa-desain/desain-custom?service=${encodeURIComponent(params.service)}`
      : "/jasa-desain/desain-custom");
  }
  const supabase = await createClient();
  const { data: service } = await supabase
    .from("design_services")
    .select("id,name,slug,short_description,description,icon_key,sort_order,is_active")
    .eq("slug", params.service ?? "")
    .eq("is_active", true)
    .maybeSingle();

  if (!service) notFound();

  let selectedPackage: DesignPackage | null = null;
  let packages: DesignPackage[] = [];
  const { data: packageRows } = await supabase
    .from("design_packages")
    .select("id,service_id,name,slug,description,price,output_summary,estimated_days,free_revision_count,additional_revision_fee,deliverable_formats,features,is_featured,sort_order,is_active")
    .eq("service_id", service.id)
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  packages = (packageRows ?? []) as DesignPackage[];
  if (params.package) selectedPackage = packages.find((item) => item.id === params.package) ?? null;
  if (!selectedPackage || packages.length === 0) notFound();

  return (
    <OrderRequestForm
      service={service as DesignService}
      packages={packages}
      selectedPackageId={selectedPackage?.id ?? null}
      initialMode="fixed"
    />
  );
}
