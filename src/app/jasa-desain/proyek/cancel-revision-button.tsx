"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useDesignFeedback } from "../ui/design-feedback-provider";
import styles from "./project-portal-section.module.css";

export default function CancelRevisionButton({ revisionId }: { revisionId: string }) {
  const [busy, setBusy] = useState(false);
  const { confirm, notify } = useDesignFeedback();
  const router = useRouter();
  async function cancel() {
    if (busy) return;
    setBusy(true);
    try {
      const accepted = await confirm({ title: "Batalkan revisi tambahan?", message: "Revisi akan dibatalkan dan invoice yang belum dibayar akan ditutup. Jangan batalkan jika sudah transfer.", confirmLabel: "Batalkan revisi", cancelLabel: "Kembali", tone: "primary" });
      if (!accepted) return;
      const response = await fetch("/api/jasa-desain/revisions/cancel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ revisionId }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Pembatalan gagal.");
      notify({ tone: "success", title: "Revisi dibatalkan", message: result.message });
      router.refresh();
    } catch (error) {
      notify({ tone: "error", title: "Revisi belum dibatalkan", message: error instanceof Error ? error.message : "Terjadi kendala." });
    } finally { setBusy(false); }
  }
  return <button className={styles.revisionCancel} type="button" disabled={busy} onClick={cancel}>{busy ? "Memproses..." : "Batalkan revisi"}</button>;
}
