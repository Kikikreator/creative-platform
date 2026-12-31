import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { DESIGN_ADMIN } from "@/lib/jasa-desain/fixed-preview-routes";
import { canSwitchDesignRole } from "@/app/jasa-desain/admin/preview/actions";

export const metadata = { title: "Akun Desainer Kiki", robots: { index: false, follow: false } };
type Props = { params: Promise<{ teamId: string; section?: string[] }>; searchParams: Promise<{ bulan?: string; brief?: string }> };

/** Old bookmarks no longer render a read-only designer or initiate sign-in via GET. */
export default async function DesignerPreviewPage({ params, searchParams }: Props) {
  await connection();
  const [{ teamId: target, section = [] }, query] = await Promise.all([params, searchParams]);
  if (target !== "kiki" || section.length > 1 || !["", "kalender", "pengiriman", "revisi", "pendapatan"].includes(section[0] ?? "")) notFound();
  if (!await getDesignAdminContext()) notFound();
  if (await canSwitchDesignRole()) {
    const search = new URLSearchParams();
    if (typeof query.bulan === "string" && /^(?:all|\d{4}-\d{2})$/.test(query.bulan)) search.set("bulan", query.bulan);
    if (!section.length && typeof query.brief === "string") search.set("brief", query.brief);
    redirect("/jasa-desain/desainer" + (section.length ? "/" + section[0] : "") + (search.size ? "?" + search : ""));
  }
  // Switch via the authenticated POST endpoint in the admin role menu.
  redirect(DESIGN_ADMIN);
}
