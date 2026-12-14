"use client";

import { useState, useTransition } from "react";
import { CalendarDays, CheckCircle2, LoaderCircle, Percent, Wallet } from "lucide-react";
import { saveDesignServiceSettings } from "./actions";

type PaymentMethod = {
  id: string;
  name: string;
  bank_name: string | null;
  account_name: string | null;
  account_number: string | null;
  qr_image_path: string | null;
  instructions: string | null;
};

const days = [
  { value: 1, label: "Senin" },
  { value: 2, label: "Selasa" },
  { value: 3, label: "Rabu" },
  { value: 4, label: "Kamis" },
  { value: 5, label: "Jumat" },
  { value: 6, label: "Sabtu" },
  { value: 7, label: "Minggu" },
];

export default function DesignSettingsForm({
  dpPercentage,
  allowFullPayment,
  calendarDays,
  platformSharePercentage,
  designerSharePercentage,
  workWeekdays,
  acceptingOrders,
  paymentMethods,
}: {
  dpPercentage: number;
  allowFullPayment: boolean;
  calendarDays: number;
  platformSharePercentage: number;
  designerSharePercentage: number;
  workWeekdays: number[];
  acceptingOrders: boolean;
  paymentMethods: PaymentMethod[];
}) {
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, startTransition] = useTransition();

  function submit(formData: FormData) {
    startTransition(async () => {
      const result = await saveDesignServiceSettings(formData);
      setMessage(result.message);
      setSuccess(result.success);
    });
  }

  return (
    <form action={submit} className="mt-6 space-y-6">
      <section className="rounded-xl border border-[#E5ECE5] bg-white p-5 md:p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EFF8EF] text-[#087D17]"><Percent size={18}/></span>
          <div><h2 className="text-[15px] font-semibold text-[#243326]">Pembayaran proyek</h2><p className="mt-0.5 text-[12px] text-[#68766A]">Ketentuan pembayaran yang digunakan saat invoice dibuat.</p></div>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5"><span className="text-[12px] font-semibold text-[#344638]">DP awal (%)</span><input type="number" name="dpPercentage" min="1" max="99" step="0.5" required defaultValue={dpPercentage} className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-[13px] outline-none focus:border-[#71B976]"/><small className="text-[11px] text-[#718073]">Persentase yang dibayar jika klien memilih DP.</small></label>
          <label className="grid gap-1.5"><span className="text-[12px] font-semibold text-[#344638]">Rentang kalender publik (hari)</span><select name="publicCalendarDays" defaultValue={calendarDays} className="h-10 rounded-lg border border-[#DCE5DC] bg-white px-3 text-[13px] outline-none focus:border-[#71B976]">{[30,60,90,120,180].map((value)=><option key={value} value={value}>{value} hari</option>)}</select><small className="text-[11px] text-[#718073]">Seberapa jauh tanggal ketersediaan ditampilkan kepada konsumen.</small></label>
        </div>
        <label className="mt-5 flex items-start gap-2 rounded-lg border border-[#E1E9E1] bg-[#F8FBF8] p-3 text-[12px] text-[#344638]">
          <input type="checkbox" name="allowFullPayment" defaultChecked={allowFullPayment} className="mt-0.5 accent-[#087D17]"/>
          <span><strong className="block font-semibold">Izinkan pembayaran penuh</strong><small className="mt-0.5 block text-[11px] text-[#718073]">Jika aktif, klien dapat memilih membayar 100% sekaligus dari portal. Jika tidak aktif, klien hanya dapat memilih DP.</small></span>
        </label>
      </section>

      <section className="rounded-xl border border-[#E5ECE5] bg-white p-5 md:p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EFF8EF] text-[#087D17]"><Wallet size={18}/></span>
          <div><h2 className="text-[15px] font-semibold text-[#243326]">Pembagian hasil</h2><p className="mt-0.5 text-[12px] text-[#68766A]">Persentase diterapkan pada pembayaran yang sudah diverifikasi.</p></div>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5"><span className="text-[12px] font-semibold text-[#344638]">Bagian pengelola (%)</span><input type="number" name="platformSharePercentage" min="0" max="100" step="0.5" required defaultValue={platformSharePercentage} className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-[13px]"/></label>
          <label className="grid gap-1.5"><span className="text-[12px] font-semibold text-[#344638]">Bagian desainer (%)</span><input type="number" name="designerSharePercentage" min="0" max="100" step="0.5" required defaultValue={designerSharePercentage} className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-[13px]"/></label>
        </div>
        <p className="mt-3 text-[12px] leading-5 text-[#68766A]">Total harus 100%. Perubahan hanya berlaku untuk pembayaran yang diverifikasi setelah pengaturan disimpan. Riwayat fee yang sudah tercatat tidak berubah.</p>
      </section>

      <section className="rounded-xl border border-[#E5ECE5] bg-white p-5 md:p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EFF8EF] text-[#087D17]"><CalendarDays size={18}/></span>
          <div><h2 className="text-[15px] font-semibold text-[#243326]">Hari operasional</h2><p className="mt-0.5 text-[12px] text-[#68766A]">Tanggal di luar hari kerja otomatis ditutup, kecuali admin membuka kapasitas khusus.</p></div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {days.map((day) => (
            <label key={day.value} className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E1E9E1] px-3 py-2 text-[12px] font-medium text-[#344638] has-[:checked]:border-[#A9D8AB] has-[:checked]:bg-[#F1F9F1]">
              <input type="checkbox" name="workWeekdays" value={day.value} defaultChecked={workWeekdays.includes(day.value)} className="accent-[#087D17]"/>
              {day.label}
            </label>
          ))}
        </div>
        <label className="mt-5 flex items-start gap-2 text-[12px] text-[#344638]">
          <input type="checkbox" name="acceptingOrders" defaultChecked={acceptingOrders} className="mt-0.5 accent-[#087D17]"/>
          <span><strong className="block font-semibold">Terima pesanan baru</strong><small className="mt-0.5 block text-[11px] text-[#718073]">Matikan sementara jika tim tidak menerima pesanan. Konsumen tidak dapat mengirim brief baru.</small></span>
        </label>
      </section>

      <section className="rounded-xl border border-[#E5ECE5] bg-white p-5 md:p-6">
        <h2 className="text-[15px] font-semibold text-[#243326]">Metode pembayaran konsumen</h2>
        <p className="mt-1 text-[12px] text-[#68766A]">Metode pembayaran khusus Jasa Desain. Rekening dan QRIS ini disimpan terpisah sehingga tidak mengubah pengaturan pembayaran Kelas Desain.</p>
        {paymentMethods.length ? <div className="mt-4 divide-y divide-[#E8EEE8] border-y border-[#E8EEE8]">
          {paymentMethods.map((method) => <div key={method.id} className="py-3">
            <strong className="text-[13px] text-[#2F4032]">{method.name}</strong>
            {method.bank_name && <p className="mt-1 text-[12px] text-[#526253]">{method.bank_name}{method.account_name ? ` · ${method.account_name}` : ""}{method.account_number ? ` · ${method.account_number}` : ""}</p>}
            {method.qr_image_path && <p className="mt-1 break-all text-[11px] text-[#718073]">QR pembayaran tersedia.</p>}
            {method.instructions && <p className="mt-1 whitespace-pre-line text-[11px] text-[#718073]">{method.instructions}</p>}
          </div>)}
        </div> : <p className="mt-4 rounded-lg bg-[#F7F9F7] p-3 text-[12px] text-[#718073]">Metode pembayaran Jasa Desain belum tersedia. Jalankan migration konfigurasi pembayaran yang disertakan bersama patch ini.</p>}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#087D17] px-5 text-[13px] font-semibold text-white transition hover:bg-[#056311] disabled:opacity-60">
          {busy ? <LoaderCircle size={15} className="animate-spin"/> : <CheckCircle2 size={15}/>} Simpan pengaturan
        </button>
        {message && <span role="status" className={`text-[12px] ${success ? "text-[#087D17]" : "text-red-600"}`}>{message}</span>}
      </div>
    </form>
  );
}
