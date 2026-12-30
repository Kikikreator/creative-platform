"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { CheckCircle2, Copy, MailPlus, ShieldCheck } from "lucide-react";

export default function MentorInvitePanel() {
  const [email, setEmail] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function createInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    setInviteUrl("");
    try {
      const supabase = createClient();
      const { data, error: rpcError } = await supabase.rpc("create_mentor_invitation", {
        p_email: email.trim().toLowerCase(),
      });
      if (rpcError) throw rpcError;
      if (typeof data !== "string" || !data) {
        throw new Error("Token undangan tidak diterima dari database.");
      }
      const url = `${window.location.origin}/register?mentor_invite=${encodeURIComponent(data)}`;
      setInviteUrl(url);
      setSuccess("Undangan berhasil dibuat. Bagikan tautan ini kepada calon Mentor.");
      setEmail("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat undangan Mentor.");
    } finally {
      setBusy(false);
    }
  }

  async function copyInvite() {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setSuccess("Tautan undangan berhasil disalin.");
    } catch {
      setError("Browser tidak mengizinkan penyalinan otomatis. Salin tautan secara manual.");
    }
  }

  return (
    <section className="rounded-2xl border border-[#EFEBF5] bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#260047]">
            <MailPlus size={20} />
          </span>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-[#211A37]">Undang Mentor Baru</h3>
            <p className="mt-1 text-xs font-normal leading-5 text-[#746B86]">
              Buat tautan undangan dan bagikan kepada calon mentor.
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 self-start sm:self-auto rounded-full bg-[#F7F3FA] px-3 py-1.5 text-xs font-medium text-[#260047]">
          <ShieldCheck size={14} /> Berlaku 7 hari
        </span>
      </div>

      <form onSubmit={createInvite} className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          required
          type="email"
          aria-label="Email calon mentor"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="Email calon mentor"
          className="h-10 min-w-0 flex-1 rounded-lg border border-[#E9E4EB] bg-white px-4 text-sm font-normal outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
        />
        <button
          type="submit"
          disabled={busy}
          aria-label={busy ? "Membuat tautan undangan" : "Buat tautan undangan"}
          style={{ height: 36, minHeight: 36, paddingInline: 12, fontSize: 12, fontWeight: 500, lineHeight: 1.25, borderRadius: 8 }}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#260047] px-3 text-xs font-medium text-white transition hover:brightness-110 disabled:opacity-50"
        >
          {busy ? "Membuat..." : "Buat tautan undangan"}
        </button>
      </form>

      {error && <p role="alert" className="mt-3 text-xs font-normal leading-5 text-rose-700">{error}</p>}
      {success && (
        <p role="status" className="mt-3 flex items-start gap-2 text-xs font-medium leading-5 text-emerald-700">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" />{success}
        </p>
      )}
      {inviteUrl && (
        <div className="mt-3 flex flex-col gap-2 rounded-xl border border-[#EFEBF5] bg-[#FAF9FC] p-3 sm:flex-row sm:items-center">
          <p className="min-w-0 flex-1 break-all text-xs font-normal leading-5 text-[#51476B]">{inviteUrl}</p>
          <button type="button" onClick={() => void copyInvite()} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-violet-50 px-4 text-[13px] font-semibold text-[#260047] hover:bg-violet-100">
            <Copy size={15} /> Salin tautan
          </button>
        </div>
      )}
      <p className="mt-3 text-xs font-normal leading-5 text-[#746B86]">
        Tautan dibagikan secara manual. Calon mentor harus mendaftar atau login dengan email yang diundang.
      </p>
    </section>
  );
}
