"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Plus, Star, X } from "lucide-react";
import { createManualTestimonial } from "./actions";

export default function ManualTestimonialForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, startTransition] = useTransition();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    formData.set("rating", String(rating));
    startTransition(async () => {
      const result = await createManualTestimonial(formData);
      setMessage(result.message);
      setSuccess(result.success);
      if (result.success) {
        form.reset();
        setRating(5);
        router.refresh();
        window.setTimeout(() => setOpen(false), 700);
      }
    });
  }

  return (
    <>
      <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E1EBE1] bg-white p-5 shadow-[0_5px_18px_rgba(20,55,23,.035)]">
        <div><span className="text-[9px] font-black tracking-[.14em] text-[#005E06]">ULASAN PELANGGAN TERDAHULU</span><h2 className="mt-1 text-base font-extrabold text-[#26372A]">Tambah testimoni manual</h2><p className="mt-1 max-w-2xl text-xs leading-5 text-[#718073]">Catat ulasan asli pelanggan yang memberikan persetujuan publikasi. Testimoni tetap masuk antrean moderasi sebelum tampil di halaman jasa desain.</p></div>
        <button type="button" onClick={() => { setMessage(""); setSuccess(false); setOpen(true); }} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-gradient-to-b from-[#17B522] to-[#005E06] px-4 text-xs font-bold text-white"><Plus size={15}/> Tambah testimoni</button>
      </section>

      {open && <div className="fixed inset-0 z-[130] flex items-center justify-center bg-[#102013]/45 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setOpen(false); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="manual-testimonial-title" className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E1EAE1] bg-white p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3"><div><span className="text-[9px] font-black tracking-[.14em] text-[#005E06]">INPUT ADMIN</span><h2 id="manual-testimonial-title" className="mt-1 text-lg font-extrabold text-[#26372A]">Tambah testimoni pelanggan</h2><p className="mt-1 text-xs leading-5 text-[#718073]">Isi berdasarkan ulasan pelanggan yang benar-benar diterima dan telah disetujui untuk dipublikasikan.</p></div><button type="button" disabled={busy} onClick={() => setOpen(false)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[#E5ECE5] text-[#718073] disabled:opacity-50" aria-label="Tutup form"><X size={18}/></button></div>

          <form onSubmit={submit} className="mt-5 grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-xs font-semibold text-[#526253]">Nama pelanggan<input name="customerName" required minLength={2} maxLength={120} placeholder="Nama lengkap pelanggan" className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-xs font-normal text-[#26372A] outline-none focus:border-[#17B522]"/></label>
              <label className="grid gap-1.5 text-xs font-semibold text-[#526253]">Daerah / domisili<input name="customerCity" required minLength={2} maxLength={100} placeholder="Kota atau kabupaten" className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-xs font-normal text-[#26372A] outline-none focus:border-[#17B522]"/></label>
            </div>
            <label className="grid gap-1.5 text-xs font-semibold text-[#526253]">Desain yang dipesan<input name="serviceName" required minLength={2} maxLength={160} placeholder="Contoh: Social Media Design" className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-xs font-normal text-[#26372A] outline-none focus:border-[#17B522]"/></label>

            <fieldset className="grid gap-2"><legend className="text-xs font-semibold text-[#526253]">Rating pelanggan</legend><div className="flex items-center gap-1.5" role="radiogroup" aria-label="Rating pelanggan">{[1,2,3,4,5].map((value) => <button key={value} type="button" role="radio" aria-checked={rating === value} onClick={() => setRating(value)} className={`grid h-9 w-9 place-items-center rounded-lg border ${rating >= value ? "border-[#E5C76C] bg-[#FFF9E8] text-[#B8860B]" : "border-[#E5E7EB] bg-white text-[#A0AAA0]"}`}><Star size={17} fill={rating >= value ? "currentColor" : "none"}/></button>)}<span className="ml-2 text-[10px] text-[#718073]">{rating} dari 5 bintang</span></div></fieldset>

            <label className="grid gap-1.5 text-xs font-semibold text-[#526253]">Isi testimoni asli dari pelanggan<textarea name="testimonial" required minLength={20} maxLength={1200} rows={4} placeholder="Tuliskan atau salin ulasan sesuai pernyataan asli pelanggan..." className="w-full rounded-lg border border-[#DCE5DC] p-3 text-xs font-normal leading-5 text-[#26372A] outline-none focus:border-[#17B522]"/></label>
            <label className="flex items-start gap-2 text-[10px] leading-5 text-[#5F6F60]"><input type="checkbox" name="consentConfirmed" required className="mt-1 accent-[#087D17]"/><span>Saya memastikan ulasan ini berasal dari pelanggan sebenarnya, tidak direkayasa, dan pelanggan telah menyetujui publikasi nama, daerah, jenis desain, rating, serta isi testimoni.</span></label>
            {message && <p role="status" className={`text-xs ${success ? "text-[#087D17]" : "text-[#B42318]"}`}>{message}</p>}
            <div className="flex flex-wrap justify-end gap-2 pt-2"><button type="button" disabled={busy} onClick={() => setOpen(false)} className="h-10 rounded-lg border border-[#DCE5DC] px-4 text-xs font-semibold text-[#526253]">Batal</button><button type="submit" disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-lg bg-gradient-to-b from-[#17B522] to-[#005E06] px-4 text-xs font-bold text-white disabled:opacity-60">{busy ? <LoaderCircle size={14} className="animate-spin"/> : <Plus size={14}/>} Simpan dan terbitkan</button></div>
          </form>
        </section>
      </div>}
    </>
  );
}
