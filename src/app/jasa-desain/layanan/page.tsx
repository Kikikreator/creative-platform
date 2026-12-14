import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import ServiceCatalog from "../service-catalog";
import {
  DEFAULT_DESIGN_SERVICES,
  type DesignPackage,
  type DesignService,
} from "../catalog-data";

export const metadata = {
  title: "Semua Layanan Desain | Kiki Kreator",
  description: "Jelajahi seluruh kategori layanan dan paket desain Kiki Kreator.",
};

async function getCatalog() {
  let services: DesignService[] = DEFAULT_DESIGN_SERVICES;
  let packages: DesignPackage[] = [];
  let databaseReady = false;

  try {
    const supabase = await createClient();
    const [{ data: serviceRows, error: serviceError }, { data: packageRows, error: packageError }] =
      await Promise.all([
        supabase
          .from("design_services")
          .select("id, name, slug, short_description, description, icon_key, sort_order, is_active")
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("design_packages")
          .select("id, service_id, name, slug, price, is_active, sort_order")
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
      ]);

    if (!serviceError && serviceRows) {
      services = serviceRows as DesignService[];
      packages = packageError ? [] : (packageRows ?? []) as DesignPackage[];
      databaseReady = !packageError;
    }
  } catch {
    // Kategori dasar tetap dapat dilihat ketika konfigurasi database belum tersedia.
  }

  return { services, packages, databaseReady };
}

export default async function AllDesignServicesPage() {
  await connection();
  const { services, packages, databaseReady } = await getCatalog();

  return <ServiceCatalog services={services} packages={packages} databaseReady={databaseReady} />;
}
