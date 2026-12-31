"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, LoaderCircle, LockKeyhole, Mail, Palette, UserPlus, UserRound, X } from "lucide-react";
import { createDesignTeamMemberAccount } from "../pengaturan/actions";
import styles from "./team-manager.module.css";
import projectStyles from "../proyek/project-admin-manager.module.css";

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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, startTransition] = useTransition();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!formOpen || !dialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLInputElement>('input[name="displayName"]')?.focus();
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
      addButtonRef.current?.focus({ preventScroll: true });
    };
  }, [formOpen]);

  function openForm() {
    setMessage("");
    setSuccess(false);
    setFormOpen(true);
  }

  function closeForm() {
    if (!busy) setFormOpen(false);
  }

  function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const formData = new FormData(event.currentTarget);
    setMessage("");
    startTransition(async () => {
      try {
        const result = await createDesignTeamMemberAccount(formData);
        setMessage(result.message);
        setSuccess(result.success);
        if (result.success) {
          setFormOpen(false);
          router.refresh();
        }
      } catch {
        setSuccess(false);
        setMessage("Akun belum dapat dibuat. Silakan periksa koneksi dan coba lagi.");
      }
    });
  }

  return (
    <div className={styles.manager}>
      <div className={styles.toolbar}>
        <span className={styles.teamCount}>{rows.length} desainer</span>
        <button ref={addButtonRef} type="button" className={styles.addButton} onClick={openForm} aria-haspopup="dialog">
          <UserPlus size={17}/> Tambahkan tim
        </button>
      </div>

      {!formOpen && success && message && <p role="status" className={styles.successMessage}>{message}</p>}

      {rows.length ? (
        <div className={`${projectStyles.tableWrap} ${styles.tableScroll}`} role="region" aria-label="Daftar desainer" tabIndex={0}>
          <table className={`${projectStyles.table} ${styles.teamTable}`}>
            <colgroup>
              <col style={{ width: "20%" }}/>
              <col style={{ width: "21%" }}/>
              <col style={{ width: "20%" }}/>
              <col style={{ width: "12%" }}/>
              <col style={{ width: "15%" }}/>
              <col style={{ width: "12%" }}/>
            </colgroup>
            <thead><tr>
              <th scope="col">Nama desainer</th>
              <th scope="col">Email pemulihan</th>
              <th scope="col">Spesialisasi</th>
              <th scope="col">Kapasitas</th>
              <th scope="col">Status akun</th>
              <th scope="col">Penugasan</th>
            </tr></thead>
            <tbody>
              {rows.map((row) => {
                const ready = row.invitation_status === "accepted" && row.is_active;
                const accountLabel = row.invitation_status === "accepted" && !row.is_active
                  ? "Nonaktif" : statusLabels[row.invitation_status];
                const accountTone = ready ? projectStyles.statusSuccess
                  : row.invitation_status === "failed" || row.invitation_status === "invited"
                    ? projectStyles.statusAttention : projectStyles.statusNeutral;
                return (
                  <tr key={row.id}>
                    <td>
                      <div className={`${projectStyles.projectButton} ${styles.identity}`}>
                        <strong>{row.display_name}</strong>
                        <small>{row.username ? `@${row.username}` : "Username belum tersedia"}</small>
                      </div>
                    </td>
                    <td><span className={projectStyles.designerCell}>{row.email || "Belum diisi"}</span></td>
                    <td><span className={projectStyles.serviceCell}>{row.specialties?.join(" · ") || "Belum diatur"}</span></td>
                    <td><span className={projectStyles.designerCell}>Maks. {row.max_concurrent_projects} proyek</span></td>
                    <td>
                      <span className={`${projectStyles.status} ${accountTone}`}>{accountLabel}</span>
                      {row.invitation_error && <small className={styles.accountError}>Catatan akun lama: {row.invitation_error}</small>}
                    </td>
                    <td><span className={`${projectStyles.status} ${ready ? projectStyles.statusSuccess : projectStyles.statusNeutral}`}>{ready ? "Siap ditugaskan" : "Belum siap"}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={projectStyles.empty} role="status">
          <Palette size={28}/><strong>Belum ada desainer</strong>
          <span>Tambahkan tim untuk membuat akun desainer pertama.</span>
        </div>
      )}

      {formOpen && <dialog
        ref={dialogRef}
        className={styles.modal}
        aria-labelledby="team-dialog-title"
        onCancel={(event) => { event.preventDefault(); closeForm(); }}
        onClick={(event) => { if (event.target === event.currentTarget) closeForm(); }}
      >
        <header className={styles.modalHeader}>
          <div>
            <h2 id="team-dialog-title">Tambah akun desainer</h2>
            <p>Desainer dapat langsung login setelah akun berhasil dibuat.</p>
          </div>
          <button type="button" className={styles.closeButton} onClick={closeForm} disabled={busy} aria-label="Tutup form"><X size={19}/></button>
        </header>
        <form onSubmit={createAccount} className={styles.form}>
          <div className={styles.formBody}>
            <p className={styles.formNote}>Tidak ada undangan email. Email hanya disimpan sebagai alamat pemulihan akun.</p>
            <fieldset disabled={busy} className={styles.formFields}>
        <label className="mt-4 grid gap-1.5"><span className="text-[11px] font-bold text-[#344638]">Nama lengkap</span><input required name="displayName" minLength={2} maxLength={100} autoComplete="name" className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-[12px] text-[#243326] outline-none focus:border-[#71B976]" placeholder="Nama desainer"/></label>
        <label className="mt-3 grid gap-1.5"><span className="text-[11px] font-bold text-[#344638]">Username login</span><div className="relative"><UserRound size={15} aria-hidden="true" className={styles.fieldIcon}/><input required name="username" minLength={3} maxLength={32} pattern="[a-zA-Z0-9][a-zA-Z0-9._-]{2,31}" autoCapitalize="none" autoComplete="off" className={`h-10 w-full rounded-lg border border-[#DCE5DC] text-[12px] text-[#243326] outline-none focus:border-[#71B976] ${styles.iconInput}`} placeholder="contoh: desainer01"/></div><span className="text-[10px] leading-4 text-[#849085]">3–32 karakter; huruf, angka, titik, garis bawah, atau tanda hubung.</span></label>
        <label className="mt-3 grid gap-1.5"><span className="text-[11px] font-bold text-[#344638]">Password awal</span><div className="relative"><LockKeyhole size={15} aria-hidden="true" className={styles.fieldIcon}/><input required type="password" name="password" minLength={8} maxLength={72} autoComplete="new-password" className={`h-10 w-full rounded-lg border border-[#DCE5DC] text-[12px] text-[#243326] outline-none focus:border-[#71B976] ${styles.iconInput}`} placeholder="Minimal 8 karakter"/></div></label>
        <label className="mt-3 grid gap-1.5"><span className="text-[11px] font-bold text-[#344638]">Email pemulihan</span><div className="relative"><Mail size={15} aria-hidden="true" className={styles.fieldIcon}/><input required type="email" name="email" autoComplete="email" className={`h-10 w-full rounded-lg border border-[#DCE5DC] text-[12px] text-[#243326] outline-none focus:border-[#71B976] ${styles.iconInput}`} placeholder="desainer@email.com"/></div></label>
        <label className="mt-3 grid gap-1.5"><span className="text-[11px] font-bold text-[#344638]">Spesialisasi</span><input name="specialties" className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-[12px] text-[#243326] outline-none focus:border-[#71B976]" placeholder="Social media, logo, poster"/></label>
        <label className={`${styles.fullField} grid gap-1.5`}><span className="text-[11px] font-bold text-[#344638]">Bio publik</span><input name="publicBio" maxLength={240} className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-[12px] text-[#243326] outline-none focus:border-[#71B976]" placeholder="Desainer spesialis social media dan branding"/></label>
        <label className="mt-3 grid gap-1.5"><span className="text-[11px] font-bold text-[#344638]">Maksimal proyek bersamaan</span><input type="number" name="maxConcurrentProjects" min="1" max="50" defaultValue="2" className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-[12px] text-[#243326] outline-none focus:border-[#71B976]"/></label>
            </fieldset>
            <fieldset disabled={busy} className={styles.formChecks}>
        <label className="mt-3 flex items-center gap-2 text-[11px] font-medium text-[#465748]"><input type="checkbox" name="isActive" defaultChecked className="accent-[#087D17]"/> Aktif menerima penugasan</label>
        <label className="mt-2 flex items-center gap-2 text-[11px] font-medium text-[#465748]"><input type="checkbox" name="isPublic" defaultChecked className="accent-[#087D17]"/> Tampilkan pada pilihan desainer konsumen</label>
            </fieldset>
            {message && !success && <p role="alert" className={styles.errorMessage}>{message}</p>}
          </div>
          <footer className={styles.formFooter}>
            <button type="button" className={styles.cancelButton} onClick={closeForm} disabled={busy}>Batal</button>
            <button type="submit" disabled={busy} className={styles.addButton}>
              {busy ? <LoaderCircle size={15} className="animate-spin"/> : <Check size={15}/>} {busy ? "Membuat akun..." : "Buat akun desainer"}
            </button>
          </footer>
        </form>
      </dialog>}
    </div>
  );
}
