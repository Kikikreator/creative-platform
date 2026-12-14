"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileText, LoaderCircle, UploadCloud, X } from "lucide-react";
import styles from "./payment-proof-form.module.css";

export default function PaymentProofForm({ invoiceId, paymentMethodId }: { invoiceId: string; paymentMethodId: string }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!file || file.type === "application/pdf") {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function selectFile(nextFile: File | null) {
    setMessage("");
    setSuccess(false);
    if (!nextFile) return;
    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (!allowedTypes.includes(nextFile.type)) {
      setFile(null);
      setMessage("Format file harus JPG, PNG, WEBP, atau PDF.");
      return;
    }
    if (nextFile.size < 1 || nextFile.size > 10 * 1024 * 1024) {
      setFile(null);
      setMessage("Ukuran bukti pembayaran maksimal 10 MB.");
      return;
    }
    setFile(nextFile);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentMethodId) { setMessage("Pilih metode pembayaran terlebih dahulu."); return; }
    if (!file) { setMessage("Pilih file bukti pembayaran."); return; }
    if (busy) return;

    setBusy(true);
    setMessage("");
    setSuccess(false);
    const form = new FormData();
    form.set("invoiceId", invoiceId);
    form.set("paymentMethodId", paymentMethodId);
    form.set("file", file);

    try {
      const response = await fetch("/api/jasa-desain/payment-proof", { method: "POST", body: form });
      const payload = await response.json();
      if (!response.ok) {
        const diagnostic = payload.diagnostic;
        const diagnosticText = diagnostic
          ? ` [${diagnostic.code || "DB"}] ${diagnostic.message || ""}${diagnostic.hint ? ` · ${diagnostic.hint}` : ""}`
          : "";
        throw new Error(`${payload.error || "Bukti pembayaran gagal dikirim."}${diagnosticText}`);
      }
      setSuccess(true);
      setMessage(payload.message || "Bukti pembayaran berhasil dikirim.");
      setFile(null);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Bukti pembayaran gagal dikirim.");
    } finally {
      setBusy(false);
    }
  }

  return <form className={styles.form} onSubmit={submit}>
    <label className={styles.filePicker}>
      <span className={styles.uploadIcon}><UploadCloud size={19} /></span>
      <strong>{file ? "Bukti pembayaran dipilih" : "Pilih bukti pembayaran"}</strong>
      <small>{file ? file.name : "JPG, PNG, WEBP, atau PDF · Maksimal 10 MB"}</small>
      <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => { const nextFile = event.currentTarget.files?.[0] ?? null; event.currentTarget.value = ""; selectFile(nextFile); }} disabled={busy} />
    </label>

    {file && <div className={styles.selectedFile}>
      {previewUrl ? <img src={previewUrl} alt="Pratinjau bukti pembayaran" className={styles.previewImage} /> : <span className={styles.selectedFileIcon}><FileText size={17} /></span>}
      <span><strong>{file.name}</strong><small>{(file.size / (1024 * 1024)).toFixed(2)} MB</small></span>
      <button type="button" onClick={() => setFile(null)} disabled={busy} aria-label="Hapus file yang dipilih"><X size={16} /></button>
    </div>}

    {message && <p role={success ? "status" : "alert"} className={success ? styles.success : styles.error}>{message}</p>}
    <button className={styles.submitButton} disabled={busy || !file || !paymentMethodId}>
      {busy ? <LoaderCircle size={16} className={styles.spin} /> : <CheckCircle2 size={16} />}
      {busy ? "Mengirim bukti..." : "Kirim bukti pembayaran"}
    </button>
    <p className={styles.helper}>Pastikan nominal dan metode pembayaran sesuai dengan invoice sebelum mengirim bukti.</p>
  </form>;
}
