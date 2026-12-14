"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, CalendarPlus, Check, ChevronLeft, ChevronRight, LoaderCircle, X } from "lucide-react";
import { saveCalendarCapacity } from "../pengaturan/actions";

type Row = { work_date: string; total_slots: number; note_internal: string };
const weekdayLabels = [
  { label: "Sen", iso: 1 }, { label: "Sel", iso: 2 }, { label: "Rab", iso: 3 },
  { label: "Kam", iso: 4 }, { label: "Jum", iso: 5 }, { label: "Sab", iso: 6 }, { label: "Min", iso: 7 },
];
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const jakartaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

export default function CalendarCapacityForm({ rows, workWeekdays }: { rows: Row[]; workWeekdays: number[] }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, startTransition] = useTransition();
  const [selectedDate, setSelectedDate] = useState(jakartaToday);
  const [slotValue, setSlotValue] = useState("2");
  const [noteValue, setNoteValue] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [month, setMonth] = useState(() => {
    const today = new Date(`${jakartaToday()}T00:00:00`);
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });

  const rowMap = useMemo(() => new Map(rows.map((row) => [row.work_date, row])), [rows]);
  const monthTitle = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(month);
  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const total = Math.ceil((offset + count) / 7) * 7;
    return Array.from({ length: total }, (_, index) => {
      const day = index - offset + 1;
      return day > 0 && day <= count ? day : null;
    });
  }, [month]);

  function chooseDate(value: string) {
    if (!value) return;
    setSelectedDate(value);
    const existing = rowMap.get(value);
    setSlotValue(String(existing?.total_slots ?? 2));
    setNoteValue(existing?.note_internal ?? "");
    const date = new Date(`${value}T00:00:00`);
    if (!Number.isNaN(date.getTime())) setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
  }

  function selectDay(day: number) {
    const key = dateKey(new Date(month.getFullYear(), month.getMonth(), day));
    if (key < jakartaToday()) return;
    chooseDate(key);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await saveCalendarCapacity(formData);
      setMessage(result.message);
      setSuccess(result.success);
      if (result.success) {
        setFormOpen(false);
        router.refresh();
      }
    });
  }

  const selectedDateLabel = selectedDate
    ? new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "Asia/Jakarta" }).format(new Date(`${selectedDate}T12:00:00+07:00`))
    : "Pilih tanggal";

  return (
    <div className="w-full text-[#17211A]">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Kapasitas kalender umum</h1>
          <p className="mt-1 max-w-3xl text-[13px] leading-5 text-[#68766A]">Atur jumlah slot pemesanan per tanggal. Sabtu dan Minggu ditandai merah jika tidak termasuk hari operasional pada pengaturan layanan.</p>
        </div>
        <button type="button" onClick={() => { setMessage(""); setSuccess(false); setFormOpen(true); }} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-gradient-to-b from-[#17B522] to-[#005E06] px-4 text-xs font-bold text-white shadow-sm"><CalendarPlus size={15}/> Atur kapasitas</button>
      </header>

      {message && <div role="status" className={`mb-4 rounded-xl border px-4 py-3 text-xs ${success ? "border-[#D5EBD5] bg-[#F2FAF2] text-[#087D17]" : "border-red-200 bg-red-50 text-red-700"}`}>{message}</div>}

      <section className="rounded-2xl border border-[#E5ECE5] bg-white p-4 shadow-[0_4px_14px_rgba(20,55,23,.025)] sm:p-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div><span className="text-[9px] font-black tracking-[.14em] text-[#005E06]">KALENDER OPERASIONAL</span><h2 className="mt-1 text-lg font-extrabold capitalize text-[#26372A]">{monthTitle}</h2></div>
          <div className="flex gap-2"><button type="button" aria-label="Bulan sebelumnya" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="grid h-9 w-9 place-items-center rounded-lg border border-[#E1E9E1] text-[#526253] hover:bg-[#F5FAF5]"><ChevronLeft size={16}/></button><button type="button" aria-label="Bulan berikutnya" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="grid h-9 w-9 place-items-center rounded-lg border border-[#E1E9E1] text-[#526253] hover:bg-[#F5FAF5]"><ChevronRight size={16}/></button></div>
        </div>
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {weekdayLabels.map((day) => <span key={day.iso} className={`py-2 text-center text-[10px] font-extrabold sm:text-xs ${workWeekdays.includes(day.iso) ? "text-[#718073]" : "text-red-600"}`}>{day.label}</span>)}
          {cells.map((day, index) => {
            if (!day) return <span key={`blank-${index}`} className="min-h-[76px] sm:min-h-[104px]"/>;
            const key = dateKey(new Date(month.getFullYear(), month.getMonth(), day));
            const iso = new Date(month.getFullYear(), month.getMonth(), day).getDay() || 7;
            const offDay = !workWeekdays.includes(iso);
            const row = rowMap.get(key);
            const past = key < jakartaToday();
            const selected = key === selectedDate;
            return <button type="button" key={key} disabled={past} onClick={() => selectDay(day)} className={`flex min-h-[76px] min-w-0 flex-col items-start gap-1.5 rounded-xl border p-2.5 text-left transition sm:min-h-[104px] sm:p-3 ${offDay ? "border-red-200 bg-red-50 text-red-700" : "border-[#E5ECE5] bg-[#FBFDFB] text-[#405242]"} ${selected ? "ring-2 ring-[#087D17] ring-offset-1" : "hover:border-[#9BC99E]"} disabled:cursor-not-allowed disabled:opacity-40`}>
              <strong className="text-xs sm:text-sm">{day}</strong>
              <small className={`max-w-full rounded-md px-1.5 py-1 text-[9px] font-bold sm:text-[10px] ${offDay ? "bg-red-100 text-red-700" : row ? row.total_slots === 0 ? "bg-red-50 text-red-600" : "bg-[#EAF7EA] text-[#087D17]" : "bg-[#F1F5F1] text-[#7B887C]"}`}>{row ? row.total_slots === 0 ? "Ditutup" : `${row.total_slots} slot` : offDay ? "Libur" : "Belum diatur"}</small>
              {selected && <span className="mt-auto text-[9px] font-bold text-[#087D17]">Dipilih</span>}
            </button>;
          })}
        </div>
        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-[#EEF2EE] pt-4 text-[10px]"><span className="flex items-center gap-1.5 text-[#718073]"><i className="h-2.5 w-2.5 rounded-sm bg-[#DDF2DD]"/> Hari operasional</span><span className="flex items-center gap-1.5 text-red-600"><i className="h-2.5 w-2.5 rounded-sm bg-red-200"/> Hari non-operasional</span><span className="text-[#879187]">Belum diatur berarti admin belum menetapkan jumlah slot. Pilih tanggal lalu klik Atur kapasitas.</span></div>
      </section>

      <section className="mt-5 rounded-2xl border border-[#E5ECE5] bg-white p-4 shadow-[0_4px_14px_rgba(20,55,23,.025)] sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-sm font-extrabold text-[#26372A]">Tanggal yang sudah diatur</h2><p className="mt-1 text-[11px] text-[#718073]">Pilih salah satu tanggal untuk melihat atau mengubah kapasitasnya.</p></div><span className="rounded-full bg-[#F1F8F1] px-2.5 py-1 text-[10px] font-bold text-[#087D17]">{rows.length} tanggal</span></div>
        {rows.length ? <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">{rows.map((row) => {
          const date = new Date(`${row.work_date}T12:00:00+07:00`);
          const iso = date.getDay() || 7;
          const offDay = !workWeekdays.includes(iso);
          return <button type="button" key={row.work_date} onClick={() => chooseDate(row.work_date)} className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-3 text-left ${selectedDate === row.work_date ? "border-[#80C784] bg-[#F5FBF5]" : "border-[#E8EEE8] bg-white hover:bg-[#FAFCFA]"}`}><span><strong className={`block text-xs ${offDay ? "text-red-600" : "text-[#344536]"}`}>{new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "Asia/Jakarta" }).format(date)}</strong>{row.note_internal && <small className="mt-1 block text-[10px] text-[#879187]">{row.note_internal}</small>}</span><span className={`shrink-0 rounded-full px-2.5 py-1 text-[9px] font-extrabold ${row.total_slots === 0 ? "bg-red-50 text-red-600" : "bg-[#EFF8EF] text-[#087D17]"}`}>{row.total_slots === 0 ? "Ditutup" : `${row.total_slots} slot`}</span></button>;
        })}</div> : <div className="py-12 text-center text-xs text-[#879187]">Belum ada kapasitas kalender yang diatur.</div>}
      </section>

      {formOpen && <div className="fixed inset-0 z-[140] flex items-center justify-center bg-[#102013]/50 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setFormOpen(false); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="capacity-modal-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E1EAE1] bg-white p-5 shadow-2xl sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><span className="text-[9px] font-black tracking-[.14em] text-[#005E06]">KALENDER OPERASIONAL</span><h2 id="capacity-modal-title" className="mt-1 text-lg font-extrabold text-[#26372A]">Atur kapasitas tanggal</h2><p className="mt-1 text-xs text-[#718073]">{selectedDateLabel}</p></div><button type="button" disabled={busy} onClick={() => setFormOpen(false)} aria-label="Tutup form" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[#E5ECE5] text-[#718073]"><X size={18}/></button></div>
          <form onSubmit={submit} className="mt-5 grid gap-4">
            <label className="grid gap-1.5"><span className="text-xs font-semibold text-[#526253]">Tanggal</span><input name="workDate" type="date" required min={jakartaToday()} value={selectedDate} onChange={(event) => chooseDate(event.target.value)} className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-xs text-[#26372A] outline-none focus:border-[#17B522]"/></label>
            <label className="grid gap-1.5"><span className="text-xs font-semibold text-[#526253]">Total slot tersedia</span><input name="totalSlots" type="number" min="0" max="500" step="1" required value={slotValue} onChange={(event) => setSlotValue(event.target.value)} className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-xs text-[#26372A] outline-none focus:border-[#17B522]"/><small className="text-[11px] leading-5 text-[#718073]">Isi 0 untuk menutup tanggal. Hari libur dapat dibuka khusus dengan kapasitas di atas 0.</small></label>
            <label className="grid gap-1.5"><span className="text-xs font-semibold text-[#526253]">Catatan internal</span><input name="noteInternal" maxLength={300} value={noteValue} onChange={(event) => setNoteValue(event.target.value)} className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-xs text-[#26372A] outline-none focus:border-[#17B522]" placeholder="Tidak ditampilkan ke publik"/></label>
            <div className="flex flex-wrap justify-end gap-2 border-t border-[#EEF2EE] pt-4"><button type="button" disabled={busy} onClick={() => setFormOpen(false)} className="h-10 rounded-lg border border-[#DCE5DC] px-4 text-xs font-semibold text-[#526253]">Batal</button><button disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-lg bg-gradient-to-b from-[#17B522] to-[#005E06] px-4 text-xs font-extrabold text-white disabled:opacity-60">{busy ? <LoaderCircle size={15} className="animate-spin"/> : <Check size={15}/>} Simpan kapasitas</button></div>
          </form>
        </section>
      </div>}
    </div>
  );
}
