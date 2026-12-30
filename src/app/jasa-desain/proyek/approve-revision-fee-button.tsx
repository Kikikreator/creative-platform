"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, LoaderCircle } from "lucide-react";
import { useDesignFeedback } from "../ui/design-feedback-provider";

export default function ApproveRevisionFeeButton({
  revisionId, fee,
}: {
  revisionId: string;
  fee: number;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();
  const { confirm, notify } = useDesignFeedback();

  async function approve() {
    if (busy) return;
    setBusy(true);
    try {
    const accepted = await confirm({
      title: "Setujui biaya revisi?",
      message: `Setelah disetujui, sistem menerbitkan invoice Rp${Number(fee).toLocaleString("id-ID")}. Revisi dikerjakan setelah pembayaran terverifikasi.`,
      confirmLabel: "Setujui biaya",
      cancelLabel: "Periksa kembali",
      tone: "primary",
    });
    if (!accepted) return;

    setMessage("");
      const response = await fetch(
        "/api/jasa-desain/revisions/approve-fee",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ revisionId }),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Persetujuan biaya gagal.");
      }
      const successMessage =
        result.message || "Biaya revisi berhasil disetujui.";
      setMessage(successMessage);
      notify({
        tone: "success",
        title: "Biaya revisi disetujui",
        message: successMessage,
      });
      router.push(`/jasa-desain/proyek/pembayaran?invoice=${encodeURIComponent(result.invoiceId)}`);
      router.refresh();
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Persetujuan biaya gagal.";
      setMessage(errorMessage);
      notify({
        tone: "error",
        title: "Persetujuan belum tersimpan",
        message: errorMessage,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3">
      <button
        type="button"
        disabled={busy}
        onClick={approve}
        className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-b from-[#17B522] to-[#005E06] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
      >
        {busy ? (
          <LoaderCircle size={14} className="animate-spin" />
        ) : (
          <CheckCircle2 size={14} />
        )}
        Setujui biaya & terbitkan invoice
      </button>
      {message && (
        <p role="status" className="mt-2 text-xs text-[#526253]">
          {message}
        </p>
      )}
    </div>
  );
}
