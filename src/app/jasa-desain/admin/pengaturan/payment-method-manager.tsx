"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, CreditCard, LoaderCircle, Pencil, QrCode, X } from "lucide-react";
import { updateDesignPaymentMethod } from "./payment-method-actions";
import styles from "./payment-method-manager.module.css";

export type PaymentMethod = {
  id: string;
  name: string;
  bank_name: string | null;
  account_name: string | null;
  account_number: string | null;
  qr_image_path: string | null;
  qr_preview_url: string | null;
  instructions: string | null;
  updated_at: string;
};

const maxQrBytes = 750 * 1024;
const allowedQrFormats = ["image/jpeg", "image/png", "image/webp"];
const isQrMethod = (method: PaymentMethod) => Boolean(method.qr_image_path) || String(method.bank_name ?? "").trim().toLowerCase() === "qris";

function getQrFileError(file: File | null) {
  if (!file) return "";
  if (!allowedQrFormats.includes(file.type)) return "Pilih gambar JPG, PNG, atau WEBP.";
  if (file.size < 1 || file.size > maxQrBytes) return "Ukuran gambar maksimal 750 KB.";
  return "";
}

export default function PaymentMethodManager({ methods }: { methods: PaymentMethod[] }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const lastTrigger = useRef<HTMLButtonElement | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<PaymentMethod | null>(null);
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [newQrUrl, setNewQrUrl] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [loadedQrUrl, setLoadedQrUrl] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [savedMessage, setSavedMessage] = useState("");
  const [busy, startTransition] = useTransition();
  const qrFileError = getQrFileError(qrFile);
  const previewUrl = newQrUrl ?? editing?.qr_preview_url ?? null;
  const canSaveQr = !qrFile || (Boolean(newQrUrl) && loadedQrUrl === newQrUrl && !qrFileError && !previewFailed);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!editing || !dialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
      lastTrigger.current?.focus({ preventScroll: true });
    };
  }, [editing]);

  useEffect(() => {
    if (!qrFile || qrFileError) {
      setNewQrUrl(null);
      return;
    }
    const url = URL.createObjectURL(qrFile);
    setNewQrUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [qrFile, qrFileError]);

  useEffect(() => { setPreviewFailed(false); }, [previewUrl]);

  function openMethod(method: PaymentMethod, trigger: HTMLButtonElement) {
    lastTrigger.current = trigger;
    setMessage("");
    setSavedMessage("");
    setQrFile(null);
    setNewQrUrl(null);
    setPreviewFailed(false);
    setLoadedQrUrl(null);
    setEditing(method);
  }

  function closeMethod() {
    if (busy) return;
    setEditing(null);
    setQrFile(null);
    setMessage("");
  }

  function clearNewQr() {
    if (fileInput.current) fileInput.current.value = "";
    setQrFile(null);
    setNewQrUrl(null);
    setLoadedQrUrl(null);
    setMessage("");
  }

  function saveMethod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || busy || !canSaveQr) return;
    const formData = new FormData(event.currentTarget);
    setMessage("");
    startTransition(async () => {
      try {
        const result = await updateDesignPaymentMethod(formData);
        if (!result.success) {
          setMessage(result.message);
          return;
        }
        setSavedMessage(result.message);
        setEditing(null);
        setQrFile(null);
        router.refresh();
      } catch {
        setMessage("Hasil penyimpanan belum dapat dipastikan. Muat ulang halaman untuk memeriksa data.");
      }
    });
  }

  return (
    <section className={styles.panel}>
      <h2>Metode pembayaran konsumen</h2>
      <p className={styles.subtitle}>Rekening dan QRIS ini khusus Jasa Desain, terpisah dari pembayaran Kelas Desain.</p>
      {savedMessage && <p className={styles.success} role="status">{savedMessage}</p>}

      {methods.length ? <div className={styles.methodList}>
        {methods.map((method) => (
          <article key={method.id} className={styles.methodRow}>
            <span className={styles.methodIcon} aria-hidden="true">{isQrMethod(method) ? <QrCode size={19}/> : <CreditCard size={19}/>}</span>
            <div className={styles.methodInfo}>
              <strong>{method.name}</strong>
              {(method.bank_name || method.account_name || method.account_number) && <span className={styles.methodDetails}>{[method.bank_name, method.account_name, method.account_number].filter(Boolean).join(" · ")}</span>}
              {method.qr_image_path && <small>QR pembayaran tersedia</small>}
              {method.instructions && <small className={styles.instructions}>{method.instructions}</small>}
            </div>
            <button type="button" className={styles.editButton} aria-label={`Edit ${method.name}`} aria-haspopup="dialog" onClick={(event) => openMethod(method, event.currentTarget)}><Pencil size={14}/> Edit</button>
          </article>
        ))}
      </div> : (
        <p className={styles.empty}>Belum ada metode pembayaran Jasa Desain yang tersedia.</p>
      )}

      {editing && <dialog
        ref={dialogRef}
        className={styles.modal}
        aria-labelledby="payment-edit-title"
        onCancel={(event) => { event.preventDefault(); closeMethod(); }}
        onClick={(event) => { if (event.target === event.currentTarget) closeMethod(); }}
      >
        <header className={styles.modalHeader}>
          <div><h2 id="payment-edit-title">Edit metode pembayaran</h2><p>{editing.name}</p></div>
          <button type="button" className={styles.closeButton} onClick={closeMethod} disabled={busy} aria-label="Tutup popup"><X size={19}/></button>
        </header>
        <form onSubmit={saveMethod} className={styles.form}>
          <input type="hidden" name="methodId" value={editing.id}/>
          <input type="hidden" name="version" value={editing.updated_at}/>
          <div className={styles.formBody}>
            <fieldset disabled={busy} className={styles.fields}>
              <label><span>Nama metode pembayaran</span><input name="name" required maxLength={100} defaultValue={editing.name} placeholder="Contoh: Transfer bank"/></label>
              <label><span>{isQrMethod(editing) ? "Nama penyedia pembayaran" : "Nama bank"}</span><input name="bankName" required maxLength={100} defaultValue={editing.bank_name ?? ""} placeholder={isQrMethod(editing) ? "QRIS" : "Nama bank"}/></label>
              <label><span>{isQrMethod(editing) ? "Nama merchant" : "Nama pemilik rekening"}</span><input name="accountName" maxLength={120} defaultValue={editing.account_name ?? ""} placeholder={isQrMethod(editing) ? "Nama merchant QRIS" : "Nama sesuai rekening"}/></label>
              {!isQrMethod(editing) || editing.account_number ? <label><span>Nomor rekening</span><input name="accountNumber" required={!isQrMethod(editing)} maxLength={64} inputMode="numeric" defaultValue={editing.account_number ?? ""} placeholder="Nomor rekening"/></label> : <input type="hidden" name="accountNumber" value=""/>}
              <label className={styles.fullField}><span>Petunjuk pembayaran</span><textarea name="instructions" rows={3} maxLength={1000} defaultValue={editing.instructions ?? ""} placeholder="Instruksi yang ditampilkan kepada klien"/></label>

              {isQrMethod(editing) && <div className={`${styles.fullField} ${styles.qrSection}`}>
                <div className={styles.qrPreview}>
                  {previewUrl && !previewFailed ? (
                    // The existing QR is a Storage URL, and replacements are local blob previews.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={previewUrl} alt={newQrUrl ? "Pratinjau QRIS baru" : "QRIS saat ini"} onLoad={() => setLoadedQrUrl(previewUrl)} onError={() => setPreviewFailed(true)} referrerPolicy="no-referrer"/>
                  ) : <div className={styles.qrPlaceholder}><QrCode size={30}/><small>{previewFailed ? "Gambar tidak dapat dimuat" : "Belum ada gambar QRIS"}</small></div>}
                  <small>{newQrUrl ? "Pratinjau QRIS baru" : "QRIS saat ini"}</small>
                </div>
                <div className={styles.qrFields}>
                  <label><span>Ganti gambar QRIS</span><input ref={fileInput} name="qrImage" type="file" required={!editing.qr_image_path} accept="image/jpeg,image/png,image/webp" aria-describedby="qr-upload-help" onChange={(event) => { setQrFile(event.target.files?.[0] ?? null); setNewQrUrl(null); setLoadedQrUrl(null); setPreviewFailed(false); setMessage(""); }}/></label>
                  <small id="qr-upload-help">JPG, PNG, atau WEBP, maksimal 750 KB. Biarkan kosong untuk mempertahankan QRIS lama.</small>
                  {qrFile && <button type="button" className={styles.clearButton} onClick={clearNewQr}>Batal ganti gambar</button>}
                  {qrFileError && <small className={styles.fileError} role="alert">{qrFileError}</small>}
                  {newQrUrl && previewFailed && <small className={styles.fileError} role="alert">Gambar baru tidak dapat dibaca. Pilih gambar QRIS lain.</small>}
                </div>
              </div>}
            </fieldset>
            <p className={styles.notice}>Perubahan akan digunakan pada pembayaran klien. Pastikan nomor rekening, nama penerima, dan QRIS sudah benar sebelum menyimpan.</p>
            {message && <p role="alert" className={styles.error}>{message}</p>}
          </div>
          <footer className={styles.modalFooter}>
            <button type="button" className={styles.editButton} onClick={closeMethod} disabled={busy}>Batal</button>
            <button type="submit" className={styles.saveButton} disabled={busy || !canSaveQr}>{busy ? <LoaderCircle size={16} className="animate-spin"/> : <Check size={16}/>} {busy ? "Menyimpan..." : "Simpan metode"}</button>
          </footer>
        </form>
      </dialog>}
    </section>
  );
}
