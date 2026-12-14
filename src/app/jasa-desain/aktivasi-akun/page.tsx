import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createDesignServerClient } from "@/lib/jasa-desain/auth-server";
import ActivateDesignerAccountForm from "./activate-form";

export const metadata = { title: "Aktivasi Akun Desainer | Kiki Kreator", robots: { index: false, follow: false } };

export default async function ActivateDesignerAccountPage() {
  await connection();
  const supabase = await createDesignServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/jasa-desain/login?reason=invitation-invalid");
  return <ActivateDesignerAccountForm />;
}
