import { redirect } from "next/navigation";

type Props = { searchParams: Promise<{ bulan?: string }> };

export const metadata = { title: "Pengawasan Revisi | Admin Kiki Kreator" };

export default async function AdminRevisionAlias({ searchParams }: Props) {
  const params = await searchParams;
  const query = new URLSearchParams({ tab: "revisi" });
  if (params.bulan) query.set("bulan", params.bulan);
  redirect(`/jasa-desain/admin/hasil-desain?${query.toString()}`);
}
