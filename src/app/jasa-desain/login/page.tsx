import { redirect } from "next/navigation";
import { getDesignStaffSession } from "@/lib/jasa-desain/auth-server";
import DesignLoginForm from "./login-form";

export const metadata = {
  title: "Login Internal Jasa Desain | Kiki Kreator",
  robots: { index: false, follow: false },
};

type Props = {
  searchParams: Promise<{ next?: string; reason?: string }>;
};

export default async function DesignLoginPage({ searchParams }: Props) {
  const params = await searchParams;
  const session = await getDesignStaffSession();

  if (session) {
    redirect(session.staff.role === "admin" ? "/jasa-desain/admin" : "/jasa-desain/desainer");
  }

  const nextPath = typeof params.next === "string" && params.next.startsWith("/jasa-desain/")
    ? params.next
    : "";

  return <DesignLoginForm nextPath={nextPath} reason={params.reason ?? ""} />;
}
