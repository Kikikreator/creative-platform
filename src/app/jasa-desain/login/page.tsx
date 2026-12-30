import { redirect } from "next/navigation";
import { getDesignAdminContext, getDesignStaffSession } from "@/lib/jasa-desain/auth-server";
import DesignLoginForm from "./login-form";
import { designAdminDestination } from "@/lib/jasa-desain/admin-destination";

export const metadata = {
  title: "Login Internal Jasa Desain | Kiki Kreator",
  robots: { index: false, follow: false },
};

type Props = {
  searchParams: Promise<{ next?: string; reason?: string }>;
};

export default async function DesignLoginPage({ searchParams }: Props) {
  const params = await searchParams;
  // Keep an already signed-in designer in their own workspace.
  const session = await getDesignStaffSession();
  if (session?.staff.role === "designer") redirect("/jasa-desain/desainer");

  const admin = await getDesignAdminContext();
  if (admin) redirect(designAdminDestination(params.next) ?? "/jasa-desain/admin");

  const nextPath = typeof params.next === "string" && params.next.startsWith("/jasa-desain/")
    ? params.next
    : "";

  return <DesignLoginForm nextPath={nextPath} reason={params.reason ?? ""} />;
}
