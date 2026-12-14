"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, LoaderCircle } from "lucide-react";
import { useDesignFeedback } from "../ui/design-feedback-provider";
import styles from "./approve-design-button.module.css";

export default function ApproveDesignButton() {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { confirm, notify } = useDesignFeedback();

  async function approve() {
    if (busy) return;
    const accepted = await confirm({
      title: "Setujui preview desain?",
      message: "Pastikan preview sudah sesuai. Jika pesanan menggunakan DP, invoice pelunasan akan otomatis muncul di menu Pembayaran setelah desain disetujui.",
      confirmLabel: "Ya, setujui desain",
      cancelLabel: "Periksa kembali",
      tone: "primary",
    });
    if (!accepted) return;

    setBusy(true);
    try {
      const response = await fetch("/api/jasa-desain/approve", { method: "POST", cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Persetujuan gagal disimpan.");

      const successMessage = payload.message || "Preview desain berhasil disetujui.";
      notify({ tone: "success", title: "Persetujuan berhasil", message: successMessage });
      router.refresh();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Persetujuan gagal disimpan.";
      notify({ tone: "error", title: "Persetujuan belum tersimpan", message: errorMessage });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.approvalActionWrap}>
      <button type="button" disabled={busy} onClick={approve} className={styles.approveButton}>
        {busy ? <LoaderCircle size={15} className={styles.spin}/> : <CheckCircle2 size={15}/>}
        {busy ? "Menyimpan..." : "Setujui desain"}
      </button>
    </div>
  );
}
