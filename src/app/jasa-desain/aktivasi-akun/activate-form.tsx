"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, LoaderCircle, LockKeyhole } from "lucide-react";
import { createDesignBrowserClient } from "@/lib/jasa-desain/auth-client";

export default function ActivateDesignerAccountForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < 8) {
      setMessage("Password minimal 8 karakter.");
      return;
    }
    if (password !== confirmation) {
      setMessage("Konfirmasi password belum sama.");
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      const supabase = createDesignBrowserClient();
      const { error: passwordError } = await supabase.auth.updateUser({ password, data: { jasa_design_password_set: true } });
      if (passwordError) throw new Error(passwordError.message);

      const response = await fetch("/api/jasa-desain/activate-invitation", { method: "POST" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Aktivasi akun belum berhasil.");

      router.replace("/jasa-desain/desainer");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Aktivasi akun belum berhasil. Coba kembali.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F7FAF7] px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-[#E4ECE4] bg-white p-6 shadow-sm">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EFF8EF] text-[#087D17]"><LockKeyhole size={20}/></span>
        <h1 className="mt-5 text-xl font-bold tracking-tight text-[#1D3021]">Aktifkan akun desainer</h1>
        <p className="mt-2 text-[13px] leading-5 text-[#68766A]">Buat password untuk menyelesaikan undangan dan membuka ruang kerja desainer Kiki Kreator.</p>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <label className="grid gap-1.5"><span className="text-[12px] font-semibold text-[#344638]">Password baru</span><div className="relative"><input type={showPassword ? "text" : "password"} required minLength={8} autoComplete="new-password" value={password} onChange={(event)=>setPassword(event.target.value)} className="h-11 w-full rounded-lg border border-[#DCE5DC] px-3 pr-11 text-[13px] outline-none focus:border-[#71B976]" placeholder="Minimal 8 karakter"/><button type="button" onClick={()=>setShowPassword((value)=>!value)} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[#718073]" aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}>{showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div></label>
          <label className="grid gap-1.5"><span className="text-[12px] font-semibold text-[#344638]">Konfirmasi password</span><input type="password" required minLength={8} autoComplete="new-password" value={confirmation} onChange={(event)=>setConfirmation(event.target.value)} className="h-11 w-full rounded-lg border border-[#DCE5DC] px-3 text-[13px] outline-none focus:border-[#71B976]" placeholder="Ulangi password"/></label>
          <button disabled={busy} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#087D17] px-4 text-[13px] font-semibold text-white disabled:opacity-60">{busy ? <LoaderCircle size={15} className="animate-spin"/> : <CheckCircle2 size={15}/>} Aktifkan akun</button>
          {message && <p role="alert" className="text-[12px] leading-5 text-red-600">{message}</p>}
        </form>
      </section>
    </main>
  );
}
