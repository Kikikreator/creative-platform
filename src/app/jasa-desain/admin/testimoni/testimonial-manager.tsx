"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, MoreHorizontal, Pencil, Plus, Star, Trash2, X, LoaderCircle } from "lucide-react";
import { createManualTestimonial, deleteManualTestimonial, moderateTestimonial, updateManualTestimonial } from "./actions";

type TestimonialRow = {
  id: string;
  project_id: string | null;
  customer_name: string;
  customer_city: string;
  service_name_snapshot: string;
  rating: number;
  testimonial: string;
  submitted_at: string;
  status: string;
  source: string;
};

type FormMode = "create" | "edit" | null;

function jakartaDateInput(value?: string | null) {
  if (!value) return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
}

function displayDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(new Date(value));
}

export default function TestimonialManager({ rows }: { rows: TestimonialRow[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<FormMode>(null);
  const [editing, setEditing] = useState<TestimonialRow | null>(null);
  const [rating, setRating] = useState(5);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TestimonialRow | null>(null);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, startTransition] = useTransition();

  function openCreate() {
    setEditing(null);
    setRating(5);
    setMessage("");
    setSuccess(false);
    setMode("create");
  }

  function openEdit(row: TestimonialRow) {
    setEditing(row);
    setRating(row.rating);
    setMessage("");
    setSuccess(false);
    setMenuId(null);
    setMode("edit");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    formData.set("rating", String(rating));
    if (editing) formData.set("id", editing.id);
    startTransition(async () => {
      const result = mode === "edit"
        ? await updateManualTestimonial(formData)
        : await createManualTestimonial(formData);
      setMessage(result.message);
      setSuccess(result.success);
      if (result.success) {
        setMode(null);
        setEditing(null);
        router.refresh();
      }
    });
  }

  function removeManualTestimonial() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    startTransition(async () => {
      const result = await deleteManualTestimonial(target.id);
      setMessage(result.message);
      setSuccess(result.success);
      if (result.success) {
        setDeleteTarget(null);
        setMenuId(null);
        router.refresh();
      }
    });
  }

  return (
    <div className="w-full">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#17211A]">Rating & testimoni</h1>
          <p className="mt-1 max-w-3xl text-[13px] leading-5 text-[#68766A]">Kelola ulasan pelanggan dari portal dan masukkan testimoni historis yang benar-benar diberikan serta telah mendapat persetujuan publikasi.</p>
        </div>
        <button type="button" onClick={openCreate} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-gradient-to-b from-[#17B522] to-[#005E06] px-4 text-xs font-bold text-white shadow-sm"><Plus size={15}/> Tambah testimoni</button>
      </header>

      {message && !mode && <div role="status" className={`mb-4 rounded-xl border px-4 py-3 text-xs ${success ? "border-[#D5EBD5] bg-[#F2FAF2] text-[#087D17]" : "border-red-200 bg-red-50 text-red-700"}`}>{message}</div>}

      <section className="rounded-2xl border border-[#E5ECE5] bg-white p-4 shadow-[0_4px_14px_rgba(20,55,23,.025)] sm:p-5">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div><h2 className="text-base font-extrabold text-[#26372A]">Daftar testimoni</h2><p className="mt-1 text-xs text-[#718073]">Testimoni manual dapat diedit atau dihapus. Ulasan portal tetap melalui moderasi.</p></div>
          <span className="rounded-full border border-[#E2EBE2] px-3 py-1.5 text-[10px] font-semibold text-[#647565]">{rows.length} ulasan</span>
        </div>

        {rows.length ? <div className="grid gap-3">
          {rows.map((item) => <article key={item.id} className="relative rounded-xl border border-[#E8EEE8] bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <strong className="text-sm text-[#26372A]">{item.customer_name}</strong>
                <p className="mt-1 text-xs text-[#64748B]">{item.service_name_snapshot}{item.customer_city ? ` · ${item.customer_city}` : ""} · {displayDate(item.submitted_at)}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-[#F1F8F1] px-2.5 py-1 text-[9px] font-bold text-[#087D17]">{item.source === "admin_manual" ? "Input manual" : "Portal klien"}</span>
                <span className={`rounded-full px-2.5 py-1 text-[9px] font-bold ${item.status === "published" ? "bg-[#EAF6EB] text-[#087D17]" : item.status === "rejected" ? "bg-[#FFF1F0] text-[#B42318]" : "bg-[#FFF8E8] text-[#946200]"}`}>{item.status === "published" ? "Dipublikasikan" : item.status === "rejected" ? "Ditolak" : "Menunggu moderasi"}</span>
                {item.source === "admin_manual" && <div className="relative">
                  <button type="button" aria-label={`Aksi testimoni ${item.customer_name}`} aria-expanded={menuId === item.id} onClick={() => setMenuId(menuId === item.id ? null : item.id)} className="grid h-8 w-8 place-items-center rounded-lg border border-[#E5ECE5] text-[#647565] hover:bg-[#F5FAF5]"><MoreHorizontal size={18}/></button>
                  {menuId === item.id && <div className="absolute right-0 top-9 z-20 grid min-w-36 gap-1 rounded-xl border border-[#E5ECE5] bg-white p-1.5 shadow-xl">
                    <button type="button" onClick={() => openEdit(item)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#344536] hover:bg-[#F3F8F3]"><Pencil size={14}/> Edit</button>
                    <button type="button" onClick={() => { setDeleteTarget(item); setMenuId(null); }} className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#B42318] hover:bg-[#FFF5F4]"><Trash2 size={14}/> Hapus</button>
                  </div>}
                </div>}
              </div>
            </div>
            <div className="mt-3 flex items-center gap-1 text-[#B8860B]">{Array.from({ length: 5 }, (_, index) => <Star key={index} size={15} fill={index < item.rating ? "currentColor" : "none"}/>)}</div>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#334155]">{item.testimonial}</p>
            {item.status === "pending" && <div className="mt-4 flex flex-wrap gap-2">
              <form action={moderateTestimonial}><input type="hidden" name="id" value={item.id}/><input type="hidden" name="status" value="published"/><button className="rounded-lg bg-gradient-to-b from-[#17B522] to-[#005E06] px-3 py-2 text-xs font-semibold text-white">Terbitkan</button></form>
              <form action={moderateTestimonial}><input type="hidden" name="id" value={item.id}/><input type="hidden" name="status" value="rejected"/><button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">Tolak</button></form>
            </div>}
          </article>)}
        </div> : <div className="rounded-xl border border-dashed border-[#DCE8DC] bg-[#FCFEFC] p-10 text-center text-sm text-[#64748B]">Belum ada testimoni dari klien.</div>}
      </section>

      {mode && <div className="fixed inset-0 z-[140] flex items-center justify-center bg-[#102013]/50 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setMode(null); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="testimonial-form-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E1EAE1] bg-white p-5 shadow-2xl sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><span className="text-[9px] font-black tracking-[.14em] text-[#005E06]">INPUT ADMIN</span><h2 id="testimonial-form-title" className="mt-1 text-lg font-extrabold text-[#26372A]">{mode === "edit" ? "Edit testimoni pelanggan" : "Tambah testimoni pelanggan"}</h2><p className="mt-1 text-xs leading-5 text-[#718073]">Isi data sesuai ulasan asli pelanggan dan tanggal ulasan yang ingin ditampilkan.</p></div><button type="button" disabled={busy} onClick={() => setMode(null)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[#E5ECE5] text-[#718073] disabled:opacity-50" aria-label="Tutup form"><X size={18}/></button></div>
          <form key={editing?.id ?? "new-testimonial"} onSubmit={submit} className="mt-5 grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-xs font-semibold text-[#526253]">Nama pelanggan<input name="customerName" required minLength={2} maxLength={120} defaultValue={editing?.customer_name ?? ""} placeholder="Nama lengkap pelanggan" className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-xs font-normal text-[#26372A] outline-none focus:border-[#17B522]"/></label>
              <label className="grid gap-1.5 text-xs font-semibold text-[#526253]">Daerah / domisili<input name="customerCity" required minLength={2} maxLength={100} defaultValue={editing?.customer_city ?? ""} placeholder="Kota atau kabupaten" className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-xs font-normal text-[#26372A] outline-none focus:border-[#17B522]"/></label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-xs font-semibold text-[#526253]">Desain yang dipesan<input name="serviceName" required minLength={2} maxLength={160} defaultValue={editing?.service_name_snapshot ?? ""} placeholder="Contoh: Social Media Design" className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-xs font-normal text-[#26372A] outline-none focus:border-[#17B522]"/></label>
              <label className="grid gap-1.5 text-xs font-semibold text-[#526253]">Tanggal testimoni<input name="submittedDate" type="date" required defaultValue={jakartaDateInput(editing?.submitted_at)} className="h-10 rounded-lg border border-[#DCE5DC] px-3 text-xs font-normal text-[#26372A] outline-none focus:border-[#17B522]"/></label>
            </div>
            <fieldset className="grid gap-2"><legend className="text-xs font-semibold text-[#526253]">Rating pelanggan</legend><div className="flex items-center gap-1.5" role="radiogroup" aria-label="Rating pelanggan">{[1,2,3,4,5].map((value) => <button key={value} type="button" role="radio" aria-checked={rating === value} onClick={() => setRating(value)} className={`grid h-9 w-9 place-items-center rounded-lg border ${rating >= value ? "border-[#E5C76C] bg-[#FFF9E8] text-[#B8860B]" : "border-[#E5E7EB] bg-white text-[#A0AAA0]"}`}><Star size={17} fill={rating >= value ? "currentColor" : "none"}/></button>)}<span className="ml-2 text-[10px] text-[#718073]">{rating} dari 5 bintang</span></div></fieldset>
            <label className="grid gap-1.5 text-xs font-semibold text-[#526253]">Isi testimoni asli dari pelanggan<textarea name="testimonial" required minLength={20} maxLength={1200} rows={4} defaultValue={editing?.testimonial ?? ""} placeholder="Tuliskan atau salin ulasan sesuai pernyataan asli pelanggan..." className="w-full rounded-lg border border-[#DCE5DC] p-3 text-xs font-normal leading-5 text-[#26372A] outline-none focus:border-[#17B522]"/></label>
            <label className="flex items-start gap-2 text-[10px] leading-5 text-[#5F6F60]"><input type="checkbox" name="consentConfirmed" required defaultChecked={mode === "edit"} className="mt-1 accent-[#087D17]"/><span>Saya memastikan ulasan ini berasal dari pelanggan sebenarnya, tidak direkayasa, dan pelanggan telah menyetujui publikasi nama, daerah, jenis desain, rating, serta isi testimoni.</span></label>
            {message && <p role="status" className={`text-xs ${success ? "text-[#087D17]" : "text-[#B42318]"}`}>{message}</p>}
            <div className="flex flex-wrap justify-end gap-2 pt-2"><button type="button" disabled={busy} onClick={() => setMode(null)} className="h-10 rounded-lg border border-[#DCE5DC] px-4 text-xs font-semibold text-[#526253]">Batal</button><button type="submit" disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-lg bg-gradient-to-b from-[#17B522] to-[#005E06] px-4 text-xs font-bold text-white disabled:opacity-60">{busy ? <LoaderCircle size={14} className="animate-spin"/> : <Check size={14}/>} {mode === "edit" ? "Simpan perubahan" : "Simpan dan terbitkan"}</button></div>
          </form>
        </section>
      </div>}

      {deleteTarget && <div className="fixed inset-0 z-[150] flex items-center justify-center bg-[#102013]/50 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setDeleteTarget(null); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="delete-testimonial-title" className="w-full max-w-md rounded-2xl border border-[#E1EAE1] bg-white p-5 shadow-2xl">
          <div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FFF1F0] text-[#B42318]"><Trash2 size={19}/></span><div><h2 id="delete-testimonial-title" className="text-base font-extrabold text-[#26372A]">Hapus testimoni?</h2><p className="mt-1 text-xs leading-5 text-[#718073]">Testimoni manual atas nama <strong className="text-[#344536]">{deleteTarget.customer_name}</strong> akan dihapus dari daftar dan halaman publik. Tindakan ini tidak dapat dibatalkan.</p></div></div>
          {message && !success && <p role="status" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{message}</p>}
          <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => setDeleteTarget(null)} className="h-10 rounded-lg border border-[#DCE5DC] px-4 text-xs font-semibold text-[#526253]">Batal</button><button type="button" disabled={busy} onClick={removeManualTestimonial} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#B42318] px-4 text-xs font-bold text-white disabled:opacity-60">{busy ? <LoaderCircle size={14} className="animate-spin"/> : <Trash2 size={14}/>} Hapus testimoni</button></div>
        </section>
      </div>}
    </div>
  );
}
