"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, LoaderCircle, Send, Star, X } from "lucide-react";

type TestimonialFormProps = {
  modal?: boolean;
  required?: boolean;
  onClose?: () => void;
  onSubmitted?: () => void;
  customerName?: string;
  customerCity?: string | null;
  serviceName?: string;
};

export default function TestimonialForm({
  modal = false,
  required = false,
  onClose,
  onSubmitted,
}: TestimonialFormProps) {
  const [rating, setRating] = useState(0);
  const [testimonial, setTestimonial] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const doneButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const canClose = Boolean(onClose) && !busy && (!required || sent);

  // Native modal dialog keeps the background inert, traps keyboard focus,
  // and is placed above the sticky header and mobile navigation.
  useEffect(() => {
    if (!modal) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousOverflow = document.body.style.overflow;
    if (!dialog.open) dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [modal]);
  useEffect(() => {
    if (sent && canClose) doneButtonRef.current?.focus();
  }, [sent, canClose]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || sent || rating < 1 || testimonial.trim().length < 20) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/jasa-desain/testimonials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, testimonial }),
      });
      const result = await response.json();
      if (!response.ok || result.success !== true) throw new Error(result.error || "Testimoni gagal dikirim.");
      setAlreadySubmitted(Boolean(result.alreadySubmitted));
      setSent(true);
      onSubmitted?.();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Testimoni gagal dikirim.");
    } finally {
      setBusy(false);
    }
  }

  const content = (
    <section className={`w-full ${modal ? "max-w-lg" : "max-w-2xl"} rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_12px_35px_rgba(20,55,23,.12)] sm:p-6`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="text-[9px] font-black tracking-[.14em] text-[#005E06]">RATING & TESTIMONI</span>
          <h2 id={titleId} className="mt-1 text-lg font-extrabold text-[#17211A]">{required ? "Proyek Anda sudah selesai!" : "Bagaimana pengalaman Anda?"}</h2>
          <p className="mt-1 text-xs leading-5 text-[#64748B]">{required ? "Terima kasih telah menggunakan layanan Kiki Kreator. Berikan penilaian sesuai pengalaman Anda untuk melanjutkan." : "Berikan penilaian untuk layanan desain Kiki Kreator."}</p>
        </div>
        {modal && canClose && <button type="button" onClick={onClose} disabled={busy} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[#E5ECE5] text-[#718073] disabled:opacity-50" aria-label="Tutup rating"><X size={17}/></button>}
      </div>

      {sent ? (
        <div className="mt-5 rounded-xl border border-[#D5EBD5] bg-[#F2FAF2] p-4">
          <div className="flex items-center gap-2 text-[#087D17]"><CheckCircle2 size={19}/><strong className="text-sm">Testimoni berhasil dikirim</strong></div>
          {!alreadySubmitted && <>
            <div className="mt-3 flex items-center gap-1 text-[#FFB800]">{Array.from({ length: 5 }, (_, index) => <Star key={index} size={17} fill={index < rating ? "currentColor" : "none"}/>)}</div>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#344536]">“{testimonial}”</p>
          </>}
          <p className="mt-3 text-xs leading-5 text-[#647565]">Terima kasih atas penilaian Anda!</p>
          {modal && canClose && <button ref={doneButtonRef} type="button" onClick={onClose} className="mt-4 inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#087D17] px-4 text-xs font-bold text-white">Selesai</button>}
        </div>
      ) : (
        <form onSubmit={submit} className="mt-5 grid gap-4">
          <fieldset disabled={busy} className="grid gap-2">
            <legend className="text-xs font-semibold text-[#526253]">Rating layanan</legend>
            <div className="flex items-center gap-2" role="radiogroup" aria-label="Rating layanan">
              {[1, 2, 3, 4, 5].map((value) => <button
                key={value}
                type="button"
                role="radio"
                aria-checked={rating === value}
                aria-label={`${value} dari 5 bintang`}
                onClick={() => setRating(value)}
                className={`grid h-10 w-10 place-items-center rounded-lg border transition ${rating >= value ? "border-[#FFD773] bg-[#FFF9E8] text-[#FFB800]" : "border-[#E5E7EB] bg-white text-[#A0AAA0]"}`}
              ><Star size={19} fill={rating >= value ? "currentColor" : "none"}/></button>)}
              <span className="ml-1 text-[10px] text-[#718073]">{rating ? `${rating} dari 5 bintang` : "Pilih bintang"}</span>
            </div>
          </fieldset>

          <label className="grid gap-1.5 text-xs font-semibold text-[#526253]">Testimoni
            <textarea value={testimonial} onChange={(event) => setTestimonial(event.target.value)} required minLength={20} maxLength={1200} rows={4}
              placeholder="Ceritakan pengalaman Anda selama proses pemesanan hingga menerima file final..."
              disabled={busy}
              className="w-full rounded-lg border border-[#DCE4DC] p-3 text-sm font-normal leading-6 text-[#17211A] outline-none focus:border-[#17B522]" />
            <span className="text-right text-[10px] font-normal text-[#879287]">{testimonial.length}/1200 karakter · minimal 20 karakter</span>
          </label>

          <p className="text-[10px] leading-5 text-[#718073]">Ulasan, nama, kota, dan layanan dapat ditampilkan di halaman testimoni publik.</p>
          <button type="submit" disabled={busy || rating < 1 || testimonial.trim().length < 20} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-gradient-to-b from-[#17B522] to-[#005E06] px-4 text-xs font-bold text-white shadow-[0_3px_9px_rgba(0,94,6,.12)] disabled:cursor-not-allowed disabled:opacity-45">
            {busy ? <LoaderCircle size={15} className="animate-spin"/> : <Send size={15}/>} {busy ? "Mengirim..." : "Kirim rating & testimoni"}
          </button>
          {message && <p role="alert" className="text-xs text-[#B42318]">{message}</p>}
        </form>
      )}
    </section>
  );

  if (!modal) return content;
  return <dialog
    ref={dialogRef}
    aria-modal="true"
    aria-labelledby={titleId}
    className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto overscroll-contain rounded-2xl border-0 bg-transparent p-0 outline-none backdrop:bg-[#102013]/55 backdrop:backdrop-blur-sm"
    onCancel={(event) => {
      event.preventDefault();
      if (canClose) onClose?.();
    }}
    onClick={(event) => {
      if (event.target === event.currentTarget && canClose) onClose?.();
    }}
  >
    {content}
  </dialog>;
}
