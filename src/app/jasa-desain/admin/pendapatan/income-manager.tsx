"use client";

import { useState, useTransition, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { Banknote, Check, Clock3, Copy, LoaderCircle, X } from "lucide-react";
import { formatIDR } from "../../catalog-data";
import { useDesignFeedback } from "../../ui/design-feedback-provider";
import { reviewDesignerWithdrawal } from "./actions";
import { AreaChart, DonutChart, type SimpleChartPoint } from "../visuals";
import styles from "../income.module.css";

type EarningRow = {
  id: string;
  amount_received: number;
  platform_amount: number;
  designer_amount: number;
  status: "held" | "available";
  created_at: string;
  project_code: string | null;
  customer_name: string | null;
  designer_name: string | null;
  invoice_number: string | null;
  invoice_type: string | null;
};

type WithdrawalRow = {
  id: string;
  amount: number;
  bank_name: string;
  account_name: string;
  account_number: string;
  status: "pending" | "approved" | "rejected" | "paid";
  requested_at: string;
  admin_note: string;
  designer_name: string | null;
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

export default function DesignIncomeManager({
  periodLabel,
  loadError,
  grossReceived,
  platformShare,
  designerShare,
  heldDesignerShare,
  pendingWithdrawals,
  earnings,
  withdrawals,
  trend,
}: {
  periodLabel: string;
  loadError: string | null;
  grossReceived: number;
  platformShare: number;
  designerShare: number;
  heldDesignerShare: number;
  pendingWithdrawals: number;
  earnings: EarningRow[];
  withdrawals: WithdrawalRow[];
  trend: SimpleChartPoint[];
}) {
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [busy, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<"withdrawals" | "fees">("withdrawals");
  const router = useRouter();
  const { confirm, notify } = useDesignFeedback();

  async function decide(
    event: MouseEvent<HTMLButtonElement>,
    id: string,
    decision: "approve" | "reject" | "paid",
  ) {
    if (busy) return;
    const form = event.currentTarget.form;

    if (decision === "paid" || decision === "reject") {
      const accepted = await confirm({
        title:
          decision === "paid"
            ? "Konfirmasi pembayaran penarikan"
            : "Tolak pengajuan penarikan?",
        message:
          decision === "paid"
            ? "Pastikan dana sudah benar-benar ditransfer ke rekening desainer sebelum menandai pengajuan sebagai sudah dibayar."
            : "Pengajuan penarikan ini akan ditolak. Tindakan ini akan dicatat pada riwayat penarikan desainer.",
        confirmLabel:
          decision === "paid" ? "Ya, sudah ditransfer" : "Ya, tolak pengajuan",
        cancelLabel: "Batal",
        tone: decision === "reject" ? "danger" : "primary",
      });
      if (!accepted) return;
    }

    const data = form ? new FormData(form) : new FormData();
    data.set("withdrawalId", id);
    data.set("decision", decision);
    startTransition(async () => {
      const result = await reviewDesignerWithdrawal(data);
      setMessages((old) => ({ ...old, [id]: result.message }));
      notify({
        tone: result.success ? "success" : "error",
        title: result.success ? "Perubahan berhasil disimpan" : "Perubahan gagal",
        message: result.message,
      });
      if (result.success) router.refresh();
    });
  }

  return (
    <div className={styles.page}>
      <header className={styles.heading}><h1>Pendapatan</h1><p>Pengajuan penarikan desainer dan rincian pembagian fee untuk {periodLabel}.</p></header>
      {loadError && <p className={styles.error}>Sebagian data keuangan belum dapat dimuat: {loadError}. Pastikan migration keuangan Jasa Desain sudah dijalankan.</p>}

      <section className={styles.summaryGrid}>
        <article className={styles.summaryCard}><span>Pembayaran diterima</span><strong>{formatIDR(grossReceived)}</strong></article>
        <article className={`${styles.summaryCard} ${styles.green}`}><span>Bagian pengelola</span><strong>{formatIDR(platformShare)}</strong></article>
        <article className={styles.summaryCard}><span>Fee desainer</span><strong>{formatIDR(designerShare)}</strong></article>
        <article className={styles.summaryCard}><span>Fee masih ditahan</span><strong>{formatIDR(heldDesignerShare)}</strong></article>
      </section>

      <section className={styles.chartGrid}>
        <article className={styles.panel}>
          <div className={styles.panelHeader}><div><h2>Tren penerimaan</h2><p>Pembayaran yang sudah diverifikasi pada {periodLabel}.</p></div></div>
          {grossReceived > 0 ? <div className={styles.chart}><AreaChart data={trend} valueLabel="Tren penerimaan pembayaran jasa desain"/></div> : <div className={styles.empty}>Belum ada pembayaran terverifikasi pada periode ini.</div>}
        </article>
        <article className={styles.panel}>
          <div className={styles.panelHeader}><div><h2>Pembagian pendapatan</h2><p>Komposisi dari fee yang sudah tercatat.</p></div></div>
          <div className="mt-5"><DonutChart firstValue={platformShare} secondValue={designerShare} firstLabel="Pengelola" secondLabel="Desainer" centerLabel="Fee tercatat"/></div>
          <p className={styles.splitNote}>Bagian desainer masih ditahan sampai proyek selesai dan seluruh invoice lunas.</p>
        </article>
      </section>

      <div className={styles.tabs} role="tablist" aria-label="Menu pendapatan admin">
        <button type="button" role="tab" aria-selected={activeTab === "withdrawals"} onClick={() => setActiveTab("withdrawals")} className={activeTab === "withdrawals" ? styles.activeTab : ""}>
          Pengajuan penarikan desainer {withdrawals.filter((item) => item.status === "pending").length > 0 && <span>{withdrawals.filter((item) => item.status === "pending").length}</span>}
        </button>
        <button type="button" role="tab" aria-selected={activeTab === "fees"} onClick={() => setActiveTab("fees")} className={activeTab === "fees" ? styles.activeTab : ""}>Rincian pembagian fee</button>
      </div>

      {activeTab === "withdrawals" ? (
        <section className={`${styles.panel} ${styles.withdrawalPanel}`}>
          <div className={styles.withdrawalHeader}><div><h2>Pengajuan penarikan desainer</h2><p>Periksa rekening dan tandai transfer setelah pembayaran dilakukan.</p></div><span>Antrean dana: {formatIDR(pendingWithdrawals)}</span></div>
          {withdrawals.length ? <div className={styles.withdrawalList}>
            {withdrawals.map((item) => <article key={item.id} className={styles.withdrawalRow}>
              <div className={styles.withdrawalMain}>
                <div className={styles.withdrawalName}><strong>{item.designer_name ?? "Desainer"}</strong><span className={`${styles.status} ${item.status === "paid" ? styles.statusPaid : item.status === "rejected" ? styles.statusRejected : ""}`}>{withdrawalLabels[item.status]}</span></div>
                <strong className={styles.amount}>{formatIDR(item.amount)}</strong>
                <div className={styles.bank}><span>{item.bank_name} · {item.account_name} · {item.account_number}</span><button type="button" onClick={() => void navigator.clipboard.writeText(item.account_number)} aria-label="Salin nomor rekening desainer"><Copy size={11}/> Salin</button></div>
                <small className={styles.date}>Diajukan {dateLabel(item.requested_at)}</small>
                {item.admin_note && <small className={styles.date}>Catatan: {item.admin_note}</small>}
                {messages[item.id] && <small className={styles.date}>{messages[item.id]}</small>}
              </div>
              {["pending", "approved"].includes(item.status) && <form className={styles.withdrawalActions} onSubmit={(event) => event.preventDefault()}>
                <input name="note" maxLength={500} placeholder="Catatan admin (opsional)"/>
                {item.status === "pending" ? <>
                  <button type="button" disabled={busy} onClick={(event) => decide(event, item.id, "approve")} className={styles.actionButton}><Check size={13}/> Setujui</button>
                  <button type="button" disabled={busy} onClick={(event) => decide(event, item.id, "reject")} className={`${styles.actionButton} ${styles.rejectButton}`}><X size={13}/> Tolak</button>
                </> : <button type="button" disabled={busy} onClick={(event) => decide(event, item.id, "paid")} className={styles.actionButton}>{busy ? <LoaderCircle size={13} className="animate-spin"/> : <Banknote size={13}/>} Tandai sudah dibayar</button>}
              </form>}
            </article>)}
          </div> : <p className={styles.empty}>Belum ada pengajuan penarikan.</p>}
        </section>
      ) : (
        <>
          <section className={styles.panel}>
            <div className={styles.panelHeader}><div><h2>Rincian pembagian fee</h2><p>Setiap pembayaran yang diverifikasi dicatat sebagai transaksi tersendiri.</p></div></div>
            {earnings.length ? <div className={`${styles.tableWrap} mt-4`}>
              <table className={styles.table}>
                <thead><tr><th>Tanggal</th><th>Proyek</th><th>Desainer</th><th style={{ textAlign: "right" }}>Diterima</th><th style={{ textAlign: "right" }}>Pengelola</th><th style={{ textAlign: "right" }}>Desainer</th><th>Status fee</th></tr></thead>
                <tbody>{earnings.map((item) => <tr key={item.id}>
                  <td>{dateLabel(item.created_at)}</td>
                  <td>{item.project_code ?? "Proyek"}<small>{item.customer_name ?? "Konsumen"} · {item.invoice_number ?? item.invoice_type ?? "Invoice"}</small></td>
                  <td>{item.designer_name ?? "—"}</td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{formatIDR(item.amount_received)}</td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{formatIDR(item.platform_amount)}</td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{formatIDR(item.designer_amount)}</td>
                  <td><span className={item.status === "available" ? "font-semibold text-[#087D17]" : "font-semibold text-[#8A6A2C]"}>{item.status === "available" ? "Tersedia" : "Ditahan"}</span></td>
                </tr>)}</tbody>
              </table>
            </div> : <p className={styles.empty}>Belum ada pembagian fee pada periode ini.</p>}
          </section>
          <p className={styles.note}><Clock3 size={14} className="mt-0.5 shrink-0"/> Fee desainer dicatat ketika pembayaran diverifikasi dan baru dapat ditarik setelah proyek selesai serta seluruh tagihan lunas.</p>
        </>
      )}
    </div>
  );
}
