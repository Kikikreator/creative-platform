"use client";

import { useState } from "react";
import { formatIDR } from "../../catalog-data";
import { finalAmount, finalInvoiceBreakdown } from "@/lib/jasa-desain/final-billing";

type Candidate = {
  total_amount: number;
  amount_paid: number;
  payment_plan: string;
  legacy_open_amount: number;
  legacy_proof_pending: boolean;
};

export function FinalBillingForm({ project, busy, onSubmit }: { project: Candidate; busy: boolean; onSubmit: (fee: number, note: string) => void }) {
  const [fee, setFee] = useState("0");
  const [note, setNote] = useState("");
  const [acc, setAcc] = useState(false);
  const nominal = Number(fee || 0);
  const valid = Number.isSafeInteger(nominal) && nominal >= 0 && nominal <= 1000000000000;
  const remaining = Math.max(Number(project.total_amount) - Number(project.amount_paid), 0);
  const total = finalAmount(project.total_amount, project.amount_paid, valid ? nominal : 0);
  return <form className="grid gap-3 rounded-xl border border-[#DCE9DC] bg-[#F7FBF7] p-4" onSubmit={event => {
    event.preventDefault();
    if (!busy && valid && acc && !project.legacy_proof_pending) onSubmit(nominal, note.trim());
  }}>
    <div><h3 className="text-sm font-semibold">Konfirmasi ACC Klien &amp; Tagihan Akhir</h3><p className="mt-1 text-xs text-[#667568]">Pastikan klien menyetujui desain dan biaya melalui WhatsApp sebelum melanjutkan.</p></div>
    {project.legacy_proof_pending && <p className="text-xs text-amber-700" role="alert">Verifikasi atau tolak bukti transfer revisi lama terlebih dahulu.</p>}
    <label className="grid gap-1 text-xs">Biaya revisi tambahan (Rp)<input type="number" min="0" max="1000000000000" step="1" value={fee} onChange={e => setFee(e.target.value)} disabled={busy} className="rounded-lg border border-[#DCE9DC] bg-white p-2.5" /></label>
    <label className="grid gap-1 text-xs">Catatan revisi / alasan biaya (opsional)<textarea rows={2} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} disabled={busy} className="rounded-lg border border-[#DCE9DC] bg-white p-2.5" /></label>
    <div className="grid gap-1.5 rounded-lg border border-[#DCE9DC] bg-white p-3 text-xs">
      <div className="flex justify-between gap-2"><span>{project.payment_plan === "dp" ? "Sisa DP / paket" : "Sisa harga paket"}</span><span>{formatIDR(Math.max(0, remaining - project.legacy_open_amount))}</span></div>
      {project.legacy_open_amount > 0 && <div className="flex justify-between gap-2"><span>Tagihan lama digabung ke pelunasan</span><span>{formatIDR(project.legacy_open_amount)}</span></div>}
      <div className="flex justify-between gap-2"><span>Biaya revisi tambahan</span><span>{formatIDR(valid ? nominal : 0)}</span></div>
      <div className="flex justify-between gap-2 border-t border-[#DCE9DC] pt-2 font-semibold text-green-800"><span>Total pelunasan</span><span>{formatIDR(total)}</span></div>
    </div>
    <label className="flex items-center gap-2 text-xs"><input type="checkbox" required checked={acc} onChange={e => setAcc(e.target.checked)} disabled={busy} /> Klien sudah ACC dan menyetujui biaya akhir melalui WhatsApp.</label>
    <button type="submit" disabled={busy || !valid || !acc || project.legacy_proof_pending} className="rounded-lg bg-[#137B26] px-4 py-2.5 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Menyimpan..." : total > 0 ? "Terbitkan Invoice Pelunasan" : "Lanjut ke Siap Kirim Final"}</button>
  </form>;
}

export function FinalInvoiceDetails({ amount, fee, legacy, note }: { amount: number; fee?: number; legacy?: number; note?: string | null }) {
  const parts = finalInvoiceBreakdown(amount, fee, legacy);
  if (!parts.fee && !parts.legacy && !note) return null;
  return <div className="mt-2 grid gap-1 rounded-lg bg-[#F4F8F4] p-3 text-xs">
    <div className="flex justify-between gap-2"><span>Sisa harga paket</span><span>{formatIDR(parts.serviceBalance)}</span></div>
    {parts.legacy > 0 && <div className="flex justify-between gap-2"><span>Tagihan tambahan lama</span><span>{formatIDR(parts.legacy)}</span></div>}
    <div className="flex justify-between gap-2"><span>Biaya revisi tambahan</span><span>{formatIDR(parts.fee)}</span></div>
    {note && <p className="whitespace-pre-wrap break-words">Catatan admin: {note}</p>}
  </div>;
}
