import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, Database } from "lucide-react";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import CatalogManager from "./catalog-manager";
import type { DesignPackage, DesignService } from "../../catalog-data";

export const metadata = {
  title: "Pengaturan Katalog Jasa Desain | Kiki Kreator",
};

export default async function JasaDesainCatalogAdminPage() {
  await connection();
  const context = await getDesignAdminContext();
  if (!context) redirect("/jasa-desain/login?next=%2Fjasa-desain%2Fadmin%2Fkatalog");
  const supabase = context.supabase;

  const [
    { data: serviceRows, error: serviceError },
    { data: packageRows, error: packageError },
  ] = await Promise.all([
    supabase.from("design_services").select("*").order("sort_order", { ascending: true }),
    supabase.from("design_packages").select("*").order("sort_order", { ascending: true }),
  ]);

  if (serviceError || packageError) {
    return (
      <main className="min-h-screen bg-white px-4 py-12 text-[#17211A]">
        <div className="mx-auto max-w-2xl rounded-2xl border border-[#E5ECE5] p-7">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#EFF9EF] text-[#005E06]">
            <Database size={23} />
          </span>
          <h1 className="mt-5 text-2xl font-extrabold tracking-tight">Database katalog belum siap</h1>
          <p className="mt-2 text-sm leading-6 text-[#68746A]">
            Jalankan migration katalog Jasa Desain terlebih dahulu. Migration ini hanya menambahkan tabel khusus Jasa Desain dan tidak mengubah tabel Kelas Desain.
          </p>
          <code className="mt-4 block overflow-x-auto rounded-lg bg-[#F5F8F5] p-3 text-xs text-[#315C35]">
            supabase/migrations/20261210_jasa_desain_public_catalog.sql
          </code>
          <p className="mt-3 text-xs text-[#879187]">
            Detail database: {(serviceError ?? packageError)?.message}
          </p>
          <Link href="/jasa-desain/layanan" className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#005E06]">
            <ArrowLeft size={16} /> Kembali ke katalog publik
          </Link>
        </div>
      </main>
    );
  }

  return (
    <CatalogManager
      services={(serviceRows ?? []) as DesignService[]}
      packages={(packageRows ?? []) as DesignPackage[]}
    />
  );
}
