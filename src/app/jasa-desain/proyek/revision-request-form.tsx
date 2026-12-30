"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, MessageSquarePlus, Send } from "lucide-react";
import styles from "./revision-request-form.module.css";
import { pasteFormattedText } from "@/lib/jasa-desain/text-format";

export default function RevisionRequestForm({ nextFee = 0 }: { nextFee?: number }) {
  const router = useRouter();
  const [description, setDescription] = useState("");
  const [links, setLinks] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return; setBusy(true); setMessage(""); setSuccess(false);
    try {
      const response = await fetch("/api/jasa-desain/revisions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ description, attachmentLinks: links.split(/\n|,/).map((v) => v.trim()).filter(Boolean) }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Revisi gagal dikirim.");
      setSuccess(true); setMessage(payload.message); setDescription(""); setLinks(""); router.replace("/jasa-desain/proyek/desain?tab=revisi"); router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Revisi gagal dikirim."); }
    finally { setBusy(false); }
  }

  return <form className={styles.form} onSubmit={submit}>
    <div className={styles.formTitle}><MessageSquarePlus size={15}/> Ajukan revisi</div>
    <small className={styles.success}>{nextFee > 0 ? `Biaya revisi berikutnya Rp${nextFee.toLocaleString("id-ID")}. Invoice hanya diterbitkan setelah kamu menyetujui biaya.` : "Pengajuan revisi berikutnya tidak dikenakan biaya."} Satukan semua catatan perubahan dalam satu pengajuan.</small>
    <label><span>Perubahan yang diminta</span><textarea required minLength={8} maxLength={3000} rows={5} value={description} onChange={(e) => setDescription(e.target.value)} onPaste={(e) => pasteFormattedText(e, description, setDescription, 3000)} placeholder="Jelaskan bagian yang ingin diubah secara spesifik..."/></label>
    <label><span>Tautan referensi tambahan (opsional)</span><textarea rows={3} value={links} onChange={(e) => setLinks(e.target.value)} onPaste={(e) => pasteFormattedText(e, links, setLinks, 2000)} placeholder="Tautan Google Drive atau referensi. Satu tautan per baris."/></label>
    <button disabled={busy}>{busy ? <LoaderCircle size={14} className={styles.spin}/> : <Send size={14}/>} Kirim revisi</button>
    {message && <small className={success ? styles.success : styles.error}>{message}</small>}
  </form>;
}
