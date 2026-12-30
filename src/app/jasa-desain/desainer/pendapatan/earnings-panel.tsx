"use client";

import { useState, useTransition } from "react";
import { Banknote, Clock3, LoaderCircle, Wallet, X } from "lucide-react";
import { formatIDR } from "../../catalog-data";
import { requestDesignerWithdrawal } from "../actions";

type Earning = {
  id: string;
  designer_amount: number;
  status: "held" | "available";
  created_at: string;
  service_name: string;
};

type Withdrawal = {
  id: string;
  amount: number;
  bank_name: string;
  account_name: string;
  account_number: string;
  status: "pending" | "approved" | "rejected" | "paid";
  requested_at: string;
  admin_note: string;
};

const withdrawalLabels = {
  pending: "Menunggu pemeriksaan",
  approved: "Disetujui",
  rejected: "Ditolak",
  paid: "Sudah dibayarkan",
} as const;

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(new Date(value));
}

function maskAccount(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits.length > 4 ? `${"•".repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}` : digits;
}

export default function DesignerEarningsPanel({
  earnings,
  withdrawals,
  monthLabel,
  loadError,
  monthlyEarnings,
  availableBalance,
  heldBalance,
  readOnly = false,
}: {
  earnings: Earning[];
  withdrawals: Withdrawal[];
  monthLabel: string;
  loadError: string | null;
  monthlyEarnings: number;
  availableBalance: number;
  heldBalance: number;
  readOnly?: boolean;
}) {
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<"earnings" | "withdrawals">("earnings");
  const [withdrawalOpen, setWithdrawalOpen] = useState(false);

  function submit(formData: FormData) {
    if (readOnly) return;
    startTransition(async () => {
      const result = await requestDesignerWithdrawal(formData);
      setMessage(result.message);
      setSuccess(result.success);
      if (result.success) window.location.reload();
    });
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-[#17211A]">Pendapatan saya</h1>
        <p className="mt-1 text-[13px] text-[#68766A]">Pantau fee proyek, saldo yang dapat ditarik, dan status pengajuan penarikan.</p>
      </header>

      {loadError && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-[12px] text-red-700">Data pendapatan belum dapat dimuat: {loadError}. Hubungi admin untuk memastikan pengaturan database.</p>}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-xl border border-[#E5ECE5] bg-white p-4"><span className="text-[12px] text-[#68766A]">Pendapatan {monthLabel}</span><strong className="mt-2 block text-xl font-bold text-[#1D3422]">{formatIDR(monthlyEarnings)}</strong></article>
        <article className="rounded-xl border border-[#E5ECE5] bg-white p-4"><span className="text-[12px] text-[#68766A]">Saldo dapat ditarik</span><strong className="mt-2 block text-xl font-bold text-[#087D17]">{formatIDR(availableBalance)}</strong></article>
        <article className="rounded-xl border border-[#E5ECE5] bg-white p-4"><span className="text-[12px] text-[#68766A]">Pendapatan ditahan</span><strong className="mt-2 block text-xl font-bold text-[#1D3422]">{formatIDR(heldBalance)}</strong></article>
        <article className="rounded-xl border border-[#E5ECE5] bg-white p-4"><span className="text-[12px] text-[#68766A]">Jumlah transaksi fee</span><strong className="mt-2 block text-xl font-bold text-[#1D3422]">{earnings.length}</strong></article>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5ECE5]">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Menu pendapatan desainer">
          <button type="button" role="tab" aria-selected={activeTab === "earnings"} onClick={() => setActiveTab("earnings")} className={`rounded-t-lg border px-4 py-3 text-[12px] font-semibold transition ${activeTab === "earnings" ? "border-[#CFE4D0] border-b-white bg-white text-[#005E06]" : "border-transparent text-[#718073] hover:bg-[#F7FAF7]"}`}>Rincian pendapatan proyek</button>
          <button type="button" role="tab" aria-selected={activeTab === "withdrawals"} onClick={() => setActiveTab("withdrawals")} className={`rounded-t-lg border px-4 py-3 text-[12px] font-semibold transition ${activeTab === "withdrawals" ? "border-[#CFE4D0] border-b-white bg-white text-[#005E06]" : "border-transparent text-[#718073] hover:bg-[#F7FAF7]"}`}>Riwayat penarikan</button>
        </div>
        {!readOnly && <button type="button" onClick={() => { setMessage(""); setSuccess(false); setWithdrawalOpen(true); }} aria-haspopup="dialog" className="mb-2 inline-flex min-h-9 items-center gap-2 rounded-lg bg-gradient-to-b from-[#17B522] to-[#005E06] px-3.5 text-[11px] font-bold text-white shadow-sm transition hover:brightness-95"><Wallet size={14}/> Ajukan penarikan</button>}
      </div>

      {activeTab === "earnings" ? (
        <section className="rounded-xl border border-[#E5ECE5] bg-white p-4 md:p-5">
          <div className="mb-3 flex items-center gap-2"><Banknote size={18} className="text-[#087D17]"/><h2 className="text-[15px] font-semibold text-[#243326]">Rincian pendapatan proyek</h2></div>
          {earnings.length ? <div className="divide-y divide-[#E8EEE8] border-y border-[#E8EEE8]">
            {earnings.map((earning) => <article key={earning.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EFF8EF] text-[#087D17]"><Banknote size={17}/></span>
              <div className="min-w-0 flex-1"><strong className="block text-[13px] font-semibold text-[#2F4032]">{earning.service_name}</strong><span className="text-[12px] text-[#718073]">{dateLabel(earning.created_at)} · {earning.status === "available" ? "Dapat ditarik" : "Ditahan sampai proyek selesai"}</span></div>
              <strong className="text-[14px] font-semibold text-[#087D17]">{formatIDR(earning.designer_amount)}</strong>
            </article>)}
          </div> : <div className="border-y border-dashed border-[#DCE5DC] py-12 text-center text-[13px] text-[#718073]">Belum ada pendapatan yang tercatat.</div>}
        </section>
      ) : (
        <section className="rounded-xl border border-[#E5ECE5] bg-white p-4 md:p-5">
          <div className="mb-3 flex items-center gap-2"><Wallet size={18} className="text-[#087D17]"/><h2 className="text-[15px] font-semibold text-[#243326]">Riwayat penarikan</h2></div>
          {withdrawals.length ? <div className="space-y-2">
            {withdrawals.map((item) => <article key={item.id} className="rounded-lg border border-[#E5ECE5] bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-[14px] text-[#243326]">{formatIDR(item.amount)}</strong><span className={`rounded-md px-2 py-1 text-[10px] font-semibold ${item.status === "paid" ? "bg-[#EAF6EB] text-[#087D17]" : item.status === "rejected" ? "bg-[#FFF1F0] text-[#B42318]" : "bg-[#F2F4F2] text-[#59665B]"}`}>{withdrawalLabels[item.status]}</span></div>
              <p className="mt-1 text-[12px] text-[#68766A]">{item.bank_name} · {maskAccount(item.account_number)}</p>
              <p className="mt-1 text-[11px] text-[#879187]">{dateLabel(item.requested_at)}</p>
              {item.admin_note && <p className="mt-2 text-[12px] text-[#68766A]">Catatan admin: {item.admin_note}</p>}
            </article>)}
          </div> : <div className="rounded-lg border border-dashed border-[#DCE5DC] p-8 text-center text-[12px] text-[#718073]">Belum ada pengajuan penarikan.</div>}
        </section>
      )}

      <p className="flex items-start gap-2 text-[12px] leading-5 text-[#68766A]"><Clock3 size={15} className="mt-0.5 shrink-0"/> Fee desainer ditahan sampai proyek selesai dan seluruh tagihan lunas. Pengajuan penarikan akan diperiksa admin.</p>

      {!readOnly && withdrawalOpen && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#102013]/45 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setWithdrawalOpen(false); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="withdrawal-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E1EAE1] bg-white p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3"><div><span className="text-[9px] font-black tracking-[.14em] text-[#005E06]">PENARIKAN FEE</span><h2 id="withdrawal-title" className="mt-1 text-lg font-extrabold text-[#243326]">Ajukan penarikan</h2><p className="mt-1 text-xs text-[#718073]">Saldo tersedia: <strong className="text-[#087D17]">{formatIDR(availableBalance)}</strong></p></div><button type="button" onClick={() => setWithdrawalOpen(false)} className="grid h-9 w-9 place-items-center rounded-lg border border-[#E5ECE5] text-[#718073]" aria-label="Tutup form"><X size={18}/></button></div>
          {availableBalance < 10000 ? (
            <div className="mt-5 rounded-xl border border-[#E7ECE7] bg-[#F8FBF8] p-4">
              <div className="flex items-center gap-2 text-[#526253]"><Clock3 size={17}/><strong className="text-sm">Saldo belum dapat ditarik</strong></div>
              <p className="mt-2 text-xs leading-5 text-[#68766A]">
                {availableBalance > 0
                  ? `Saldo tersedia saat ini ${formatIDR(availableBalance)}. Minimum penarikan adalah Rp10.000.`
                  : heldBalance > 0
                    ? `Saldo tersedia saat ini Rp0. Pendapatan sebesar ${formatIDR(heldBalance)} masih ditahan sampai proyek selesai, file final diserahkan, dan seluruh tagihan lunas.`
                    : "Belum ada pendapatan yang berstatus dapat ditarik."}
              </p>
              <p className="mt-2 text-xs leading-5 text-[#68766A]">Setelah syarat tersebut terpenuhi, saldo akan masuk ke bagian saldo dapat ditarik dan pengajuan bisa dilakukan dari halaman ini.</p>
              <div className="mt-4 flex justify-end"><button type="button" onClick={() => setWithdrawalOpen(false)} className="h-10 rounded-lg border border-[#DCE5DC] bg-white px-4 text-xs font-semibold text-[#526253]">Mengerti</button></div>
            </div>
          ) : (
            <form action={submit} className="mt-5 space-y-3">
              <label className="grid gap-1.5"><span className="text-[12px] font-semibold text-[#344638]">Jumlah penarikan (Rp)</span><input name="amount" type="number" min="10000" max={availableBalance} step="1000" required className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-[13px]" placeholder="Contoh: 150000"/></label>
              <label className="grid gap-1.5"><span className="text-[12px] font-semibold text-[#344638]">Nama bank</span><input name="bankName" required maxLength={100} className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-[13px]" placeholder="BCA, BRI, BNI, Mandiri, BSI"/></label>
              <label className="grid gap-1.5"><span className="text-[12px] font-semibold text-[#344638]">Nama pemilik rekening</span><input name="accountName" required maxLength={120} className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-[13px]" placeholder="Nama sesuai rekening"/></label>
              <label className="grid gap-1.5"><span className="text-[12px] font-semibold text-[#344638]">Nomor rekening</span><input name="accountNumber" required inputMode="numeric" maxLength={30} className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-[13px]" placeholder="Masukkan nomor rekening"/></label>
              {message && <p role="status" className={`text-xs ${success ? "text-[#087D17]" : "text-red-600"}`}>{message}</p>}
              <div className="flex flex-wrap justify-end gap-2 pt-2"><button type="button" onClick={() => setWithdrawalOpen(false)} className="h-10 rounded-lg border border-[#DCE5DC] px-4 text-xs font-semibold text-[#526253]">Batal</button><button disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#087D17] px-4 text-xs font-semibold text-white disabled:opacity-50">{busy ? <LoaderCircle size={14} className="animate-spin"/> : <Wallet size={14}/>} Kirim pengajuan</button></div>
            </form>
          )}
        </section>
      </div>}
    </div>
  );
}
