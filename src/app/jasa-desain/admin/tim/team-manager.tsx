"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, LoaderCircle, LockKeyhole, Mail, Palette, UserPlus, UserRound } from "lucide-react";
import { createDesignTeamMemberAccount } from "../pengaturan/actions";
import styles from "./team-manager.module.css";

type TeamRow = {
  id: string;
  auth_user_id: string | null;
  email: string | null;
  username: string | null;
  invitation_status: "not_invited" | "invited" | "accepted" | "failed";
  invitation_error: string;
  invited_at: string | null;
  accepted_at: string | null;
  display_name: string;
  specialties: string[];
  public_bio: string;
  is_public: boolean;
  is_active: boolean;
  max_concurrent_projects: number;
};

const statusLabels: Record<TeamRow["invitation_status"], string> = {
  not_invited: "Belum memiliki akun",
  invited: "Menunggu aktivasi lama",
  accepted: "Akun aktif",
  failed: "Perlu pemeriksaan",
};

export default function DesignTeamManager({ rows }: { rows: TeamRow[] }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, startTransition] = useTransition();

  function createAccount(formData: FormData) {
    startTransition(async () => {
      const result = await createDesignTeamMemberAccount(formData);
      setMessage(result.message);
      setSuccess(result.success);
      if (result.success) {
        formRef.current?.reset();
        router.refresh();
      }
    });
  }

  return (
    <div className="mt-6 grid gap-6 xl:grid-cols-[390px_minmax(0,1fr)]">
      <form ref={formRef} action={createAccount} className="h-fit rounded-2xl border border-[#E2EAE2] bg-white p-5 shadow-[0_8px_24px_rgba(22,54,24,.045)]">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF8EF] text-[#087D17]"><UserPlus size={17}/></span>
          <div><strong className="text-[14px] font-extrabold text-[#243326]">Tambah akun desainer</strong><p className="mt-0.5 text-[10px] text-[#7B897D]">Buat akun secara langsung dari Admin.</p></div>
        </div>
        <p className="mt-3 rounded-lg bg-[#F5FAF5] p-3 text-[11px] leading-5 text-[#526653]">Tidak ada undangan email. Desainer dapat langsung login setelah akun berhasil dibuat. Email hanya disimpan sebagai alamat pemulihan akun.</p>

        <label className="mt-4 grid gap-1.5"><span className="text-[11px] font-bold text-[#344638]">Nama lengkap</span><input required name="displayName" minLength={2} maxLength={100} autoComplete="name" className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-[12px] text-[#243326] outline-none focus:border-[#71B976]" placeholder="Nama desainer"/></label>
        <label className="mt-3 grid gap-1.5"><span className="text-[11px] font-bold text-[#344638]">Username login</span><div className="relative"><UserRound size={15} aria-hidden="true" className={styles.fieldIcon}/><input required name="username" minLength={3} maxLength={32} pattern="[a-zA-Z0-9][a-zA-Z0-9._-]{2,31}" autoCapitalize="none" autoComplete="off" className={`h-10 w-full rounded-lg border border-[#DCE5DC] text-[12px] text-[#243326] outline-none focus:border-[#71B976] ${styles.iconInput}`} placeholder="contoh: desainer01"/></div><span className="text-[10px] leading-4 text-[#849085]">3–32 karakter; huruf, angka, titik, garis bawah, atau tanda hubung.</span></label>
        <label className="mt-3 grid gap-1.5"><span className="text-[11px] font-bold text-[#344638]">Password awal</span><div className="relative"><LockKeyhole size={15} aria-hidden="true" className={styles.fieldIcon}/><input required type="password" name="password" minLength={8} maxLength={72} autoComplete="new-password" className={`h-10 w-full rounded-lg border border-[#DCE5DC] text-[12px] text-[#243326] outline-none focus:border-[#71B976] ${styles.iconInput}`} placeholder="Minimal 8 karakter"/></div></label>
        <label className="mt-3 grid gap-1.5"><span className="text-[11px] font-bold text-[#344638]">Email pemulihan</span><div className="relative"><Mail size={15} aria-hidden="true" className={styles.fieldIcon}/><input required type="email" name="email" autoComplete="email" className={`h-10 w-full rounded-lg border border-[#DCE5DC] text-[12px] text-[#243326] outline-none focus:border-[#71B976] ${styles.iconInput}`} placeholder="desainer@email.com"/></div></label>
        <label className="mt-3 grid gap-1.5"><span className="text-[11px] font-bold text-[#344638]">Spesialisasi</span><input name="specialties" className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-[12px] text-[#243326] outline-none focus:border-[#71B976]" placeholder="Social media, logo, poster"/></label>
        <label className="mt-3 grid gap-1.5"><span className="text-[11px] font-bold text-[#344638]">Bio publik</span><input name="publicBio" maxLength={240} className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-[12px] text-[#243326] outline-none focus:border-[#71B976]" placeholder="Desainer spesialis social media dan branding"/></label>
        <label className="mt-3 grid gap-1.5"><span className="text-[11px] font-bold text-[#344638]">Maksimal proyek bersamaan</span><input type="number" name="maxConcurrentProjects" min="1" max="50" defaultValue="2" className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-[12px] text-[#243326] outline-none focus:border-[#71B976]"/></label>
        <label className="mt-3 flex items-center gap-2 text-[11px] font-medium text-[#465748]"><input type="checkbox" name="isActive" defaultChecked className="accent-[#087D17]"/> Aktif menerima penugasan</label>
        <label className="mt-2 flex items-center gap-2 text-[11px] font-medium text-[#465748]"><input type="checkbox" name="isPublic" defaultChecked className="accent-[#087D17]"/> Tampilkan pada pilihan desainer konsumen</label>
        <button disabled={busy} className="mt-5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#17B522] to-[#087D17] px-4 text-[12px] font-bold text-white shadow-[0_5px_12px_rgba(8,125,23,.16)] transition hover:brightness-105 disabled:opacity-60">{busy ? <LoaderCircle size={14} className="animate-spin"/> : <Check size={14}/>} Buat akun desainer</button>
        {message && <p role="status" className={`mt-3 rounded-lg p-3 text-[11px] leading-5 ${success ? "bg-[#EFF8EF] text-[#087D17]" : "bg-[#FFF3F2] text-[#B42318]"}`}>{message}</p>}
      </form>

      <section className="min-w-0 rounded-2xl border border-[#E2EAE2] bg-white p-5 shadow-[0_8px_24px_rgba(22,54,24,.045)]">
        <div className="mb-3 flex items-center justify-between gap-3"><div><strong className="text-[14px] font-extrabold text-[#243326]">Daftar desainer</strong><p className="mt-1 text-[10px] text-[#899489]">Username login, email pemulihan, dan kesiapan menerima proyek.</p></div><span className="rounded-full bg-[#EFF8EF] px-3 py-1 text-[10px] font-bold text-[#087D17]">{rows.length} orang</span></div>
        {rows.length ? <div className="divide-y divide-[#EDF2ED] border-y border-[#EDF2ED]">
          {rows.map((row) => <article key={row.id} className="flex flex-wrap items-start gap-3 py-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF8EF] text-[#087D17]"><Palette size={18}/></span>
            <div className="min-w-0 flex-1"><strong className="block text-[13px] font-bold text-[#2D3D30]">{row.display_name}</strong><span className="mt-0.5 block text-[11px] font-semibold text-[#087D17]">{row.username ? `@${row.username}` : "Username belum tersedia"}</span><span className="mt-0.5 block break-all text-[11px] text-[#637164]">{row.email || "Email pemulihan belum diisi"}</span><span className="mt-1 block text-[10px] text-[#718073]">{row.specialties?.join(" · ") || "Spesialisasi belum diatur"} · Maks. {row.max_concurrent_projects} proyek</span>
              {row.invitation_error && <p className="mt-2 rounded-lg bg-[#FFF6F4] p-2.5 text-[10px] leading-5 text-[#A33A2F]">Catatan akun lama: {row.invitation_error}</p>}
            </div>
            <div className="flex min-w-[130px] flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-1 text-[9px] font-bold ${row.invitation_status === "accepted" && row.is_active ? "bg-[#EAF6EB] text-[#087D17]" : "bg-[#F2F4F2] text-[#59665B]"}`}>{row.invitation_status === "accepted" && !row.is_active ? "Nonaktif" : statusLabels[row.invitation_status]}</span>
              {row.invitation_status === "accepted" && row.is_active && <span className="rounded-full bg-[#EFF8EF] px-2.5 py-1 text-[9px] font-bold text-[#087D17]">Siap ditugaskan</span>}
            </div>
          </article>)}
        </div> : <div className="grid justify-items-center gap-2 py-14 text-center"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF8EF] text-[#087D17]"><Palette size={22}/></span><strong className="text-[12px] font-bold text-[#405242]">Belum ada desainer</strong><span className="text-[10px] text-[#879187]">Buat akun desainer pertama melalui formulir.</span></div>}
      </section>
    </div>
  );
}
