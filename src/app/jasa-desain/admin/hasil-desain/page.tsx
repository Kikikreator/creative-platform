import { redirect } from "next/navigation";

export default async function LegacyPage({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  const { bulan } = await searchParams;
  redirect("/jasa-desain/admin/proyek" + (typeof bulan === "string" && /^(?:all|\d{4}-\d{2})$/.test(bulan) ? "?bulan=" + encodeURIComponent(bulan) : ""));
}
