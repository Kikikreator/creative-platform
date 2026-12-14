import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { ArrowUpRight, BookOpen, Palette } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getPrimaryRole, normalizeRoles } from "@/lib/auth/roles";
import styles from "./home.module.css";

export const metadata: Metadata = {
  title: "Kiki Kreator | Kelas Desain & Jasa Desain",
  description: "Pilih Kelas Desain atau Jasa Desain dari Kiki Kreator.",
};

export default async function Home() {
  // Pertahankan perilaku lama: pengguna yang sudah masuk langsung ke workspace.
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const { data: roleRows, error: roleError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (roleError) redirect("/login?reason=role-check-failed");

    const primaryRole = getPrimaryRole(normalizeRoles(roleRows));
    if (primaryRole === "admin") redirect("/admin");
    if (primaryRole === "instructor") redirect("/mentor");
    if (primaryRole === "member") redirect("/dashboard");
    redirect("/login?reason=role-unassigned");
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.header}>
          <Link href="/" className={styles.brand} aria-label="Kiki Kreator beranda">
            <Image
              src="/logo_brand.png"
              alt=""
              width={46}
              height={46}
              priority
              className={styles.logo}
            />
            <span>Kiki Kreator</span>
          </Link>
        </header>

        <section className={styles.selector} aria-label="Pilih layanan Kiki Kreator">
          <div className={styles.cards}>
            <Link href="/kelas-desain" className={`${styles.card} ${styles.classCard}`}>
              <div className={`${styles.visual} ${styles.classVisual}`} aria-hidden="true">
                <span className={styles.classOrb} />
                <span className={styles.classOrbit} />
                <span className={styles.classPaper}>
                  <i />
                  <i />
                  <i />
                  <b />
                </span>
                <span className={styles.classIcon}>
                  <BookOpen size={52} strokeWidth={1.65} />
                </span>
                <span className={styles.classSpark}>✳</span>
              </div>

              <div className={styles.cardBody}>
                <div className={styles.cardCopy}>
                  <h1>Kelas Desain</h1>
                  <p>Belajar, berlatih, dan kembangkan kemampuan desainmu.</p>
                </div>
                <span className={`${styles.arrow} ${styles.classArrow}`} aria-hidden="true">
                  <ArrowUpRight size={23} strokeWidth={1.9} />
                </span>
              </div>
            </Link>

            <Link href="/jasa-desain" className={`${styles.card} ${styles.serviceCard}`}>
              <div className={`${styles.visual} ${styles.serviceVisual}`} aria-hidden="true">
                <span className={styles.serviceOrb} />
                <span className={styles.serviceGrid} />
                <span className={styles.designBoard}>
                  <i />
                  <b />
                  <em />
                  <small />
                </span>
                <span className={styles.serviceIcon}>
                  <Palette size={50} strokeWidth={1.65} />
                </span>
                <span className={styles.serviceSpark}>✳</span>
              </div>

              <div className={styles.cardBody}>
                <div className={styles.cardCopy}>
                  <h2>Jasa Desain</h2>
                  <p>Pesan desain profesional untuk brand dan kebutuhan visualmu.</p>
                </div>
                <span className={`${styles.arrow} ${styles.serviceArrow}`} aria-hidden="true">
                  <ArrowUpRight size={23} strokeWidth={1.9} />
                </span>
              </div>
            </Link>
          </div>
        </section>

        <footer className={styles.footer}>
          © {new Date().getFullYear()} Kiki Kreator
        </footer>
      </div>
    </main>
  );
}
