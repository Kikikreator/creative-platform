"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileImage, FileText, LoaderCircle, UploadCloud, X } from "lucide-react";
import styles from "./designer-file-upload.module.css";

type Feedback = { kind: "success" | "error"; text: string } | null;

function fileSizeLabel(size: number) {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

function extensionOf(name: string) {
  return name.includes(".") ? name.split(".").pop()?.toLowerCase() ?? "" : "";
}

export default function DesignerFileUpload({ projectId }: { projectId: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [busy, setBusy] = useState(false);
  const [uploadedName, setUploadedName] = useState("");

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.currentTarget.files?.[0] ?? null;
    if (!selected) return;

    const extension = extensionOf(selected.name);
    if (!["jpg", "jpeg", "png", "webp", "pdf"].includes(extension)) {
      setFile(null);
      setFeedback({ kind: "error", text: "Format preview tidak didukung. Pilih file JPG, JPEG, PNG, WEBP, atau PDF." });
      event.currentTarget.value = "";
      return;
    }
    if (selected.size < 1) {
      setFile(null);
      setFeedback({ kind: "error", text: "File kosong atau tidak dapat dibaca. Pilih file lain." });
      event.currentTarget.value = "";
      return;
    }
    if (selected.size > 25 * 1024 * 1024) {
      setFile(null);
      setFeedback({ kind: "error", text: "Ukuran file maksimal 25 MB." });
      event.currentTarget.value = "";
      return;
    }

    setFile(selected);
    setUploadedName("");
    setFeedback(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) {
      if (!file) setFeedback({ kind: "error", text: "Pilih file terlebih dahulu sebelum mengirim." });
      return;
    }

    const fileBeingUploaded = file;
    setBusy(true);
    setFeedback(null);

    const data = new FormData();
    data.set("projectId", projectId);
    data.set("category", "preview");
    data.set("file", fileBeingUploaded);

    try {
      const response = await fetch("/api/jasa-desain/designer-files", {
        method: "POST",
        body: data,
        cache: "no-store",
      });
      const payload = await response.json().catch(() => null) as { success?: boolean; message?: string; error?: string } | null;
      if (!response.ok || payload?.success !== true) {
        throw new Error(payload?.error || "Unggahan belum berhasil. Periksa koneksi dan coba kembali.");
      }

      setUploadedName(fileBeingUploaded.name);
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      setFeedback({ kind: "success", text: payload.message || "Preview berhasil diunggah dan dapat diperiksa klien." });
      router.refresh();
    } catch (error) {
      setFeedback({
        kind: "error",
        text: error instanceof Error ? error.message : "Unggahan gagal. Periksa koneksi lalu coba kembali.",
      });
    } finally {
      setBusy(false);
    }
  }

  function clearSelection() {
    if (busy) return;
    setFile(null);
    setFeedback(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className={styles.uploadCard}>
      <div className={styles.uploadIntro}>
        <span className={styles.uploadIcon}><FileImage size={19}/></span>
        <div>
          <strong>Unggah preview desain</strong>
          <p>Kirim hasil awal agar klien dapat memeriksa desain melalui portal proyek.</p>
        </div>
      </div>

      <form onSubmit={submit}>
        <input
          ref={inputRef}
          className={styles.nativeFileInput}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
          onChange={handleFileChange}
          disabled={busy}
          aria-label="Pilih file preview desain"
        />
        <button
          type="button"
          className={styles.filePicker}
          onClick={() => { setFeedback(null); inputRef.current?.click(); }}
          disabled={busy}
        >
          <UploadCloud size={21}/>
          <span>
            <strong>{file ? "Ganti file yang dipilih" : "Pilih file dari perangkat"}</strong>
            <small>JPG, JPEG, PNG, WEBP, atau PDF · Maksimal 25 MB</small>
          </span>
        </button>

        {file ? (
          <div className={styles.selectedFile} role="status" aria-live="polite">
            <span className={styles.selectedFileIcon}><FileText size={17}/></span>
            <span className={styles.selectedFileInfo}>
              <strong title={file.name}>{file.name}</strong>
              <small>{fileSizeLabel(file.size)} · Siap diunggah</small>
            </span>
            <button type="button" onClick={clearSelection} disabled={busy} aria-label="Batalkan pilihan file"><X size={16}/></button>
          </div>
        ) : uploadedName ? (
          <div className={styles.selectedFile}>
            <span className={styles.selectedFileIcon}><CheckCircle2 size={17}/></span>
            <span className={styles.selectedFileInfo}>
              <strong title={uploadedName}>{uploadedName}</strong>
              <small>Berhasil tersimpan</small>
            </span>
          </div>
        ) : (
          <p className={styles.noFile}>Belum ada file dipilih.</p>
        )}

        <div className={styles.uploadFooter}>
          <p>Preview tersedia di Portal Proyek → File desain klien setelah berhasil disimpan.</p>
          <button type="submit" disabled={!file || busy}>
            {busy ? <LoaderCircle size={16} className={styles.spin}/> : <UploadCloud size={16}/>}
            {busy ? "Mengunggah..." : "Kirim preview"}
          </button>
        </div>
      </form>

      {feedback && (
        <p className={`${styles.feedback} ${feedback.kind === "success" ? styles.feedbackSuccess : styles.feedbackError}`} role="status" aria-live="polite">
          {feedback.kind === "success" && <CheckCircle2 size={16}/>} {feedback.text}
        </p>
      )}
    </div>
  );
}
