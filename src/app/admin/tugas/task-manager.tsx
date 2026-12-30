"use client";

import { useConfirmDialog } from "@/components/ui/confirm-dialog-provider";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import AdminTaskTabs from "@/components/admin/admin-task-tabs";
import { createClient } from "@/lib/supabase/client";
import { materialError, useMaterialAutoSync, isMaterialAccessError } from "@/lib/materials/material-workspace";
import { hasTaskRichTextContent, normalizeTaskRichText, TaskRichTextEditor } from "@/components/ui/task-rich-text";
import {
  BookOpen,
  CalendarClock,
  ChevronDown,
  ClipboardList,
  FileText,
  Layers3,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from "lucide-react";

export type TaskCourseOption = {
  id: string;
  title: string;
  slug: string;
  status: string;
};

type SectionRow = {
  id: string;
  course_id: string;
  title: string;
  position: number | null;
};

type LessonRow = {
  id: string;
  section_id: string;
  title: string;
  position: number | null;
  status: string;
};

type CourseTask = {
  id: string;
  course_id: string;
  section_id: string;
  anchor_lesson_id: string | null;
  placement: "section_start" | "before_lesson" | "after_lesson" | "section_end";
  position: number;
  title: string;
  description: string | null;
  instructions: string;
  submission_type: "text" | "file" | "link" | "text_and_file";
  reference_url: string | null;
  reference_label: string | null;
  due_at: string | null;
  max_score: number;
  is_required: boolean;
  allow_late_submission: boolean;
  status: "draft" | "published";
  created_at: string;
  updated_at: string;
};

type CertificateSettingsRow = {
  course_id: string;
  enabled: boolean;
  passing_score: number | string;
  final_task_id: string | null;
  issuer_name: string | null;
  issuer_title: string | null;
  signature_name: string | null;
  template_path: string | null;
  template_mime_type: string | null;
  template_width: number | null;
  template_height: number | null;
  name_box_x: number | string | null;
  name_box_y: number | string | null;
  name_box_width: number | string | null;
  name_box_height: number | string | null;
  name_font_min_size: number | string | null;
  name_font_max_size: number | string | null;
  name_font_color: string | null;
  name_font_bold: boolean | null;
  name_font_family: string | null;
};

type TaskFormState = {
  title: string;
  description: string;
  instructions: string;
  section_id: string;
  placement: CourseTask["placement"];
  anchor_lesson_id: string;
  position: string;
  submission_type: CourseTask["submission_type"];
  reference_url: string;
  reference_label: string;
  due_at: string;
  max_score: string;
  is_required: boolean;
  allow_late_submission: boolean;
  status: CourseTask["status"];
};

const emptyForm: TaskFormState = {
  title: "",
  description: "",
  instructions: "",
  section_id: "",
  placement: "section_end",
  anchor_lesson_id: "",
  position: "0",
  submission_type: "file",
  reference_url: "",
  reference_label: "Buka Referensi",
  due_at: "",
  max_score: "100",
  is_required: true,
  allow_late_submission: false,
  status: "draft",
};

function formatDate(value: string | null) {
  if (!value) return "Tanpa tenggat";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Tanpa tenggat";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function toDateTimeLocal(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function placementLabel(placement: CourseTask["placement"]) {
  const labels: Record<CourseTask["placement"], string> = {
    section_start: "Di awal Bab",
    before_lesson: "Sebelum materi",
    after_lesson: "Sesudah materi",
    section_end: "Di akhir Bab",
  };
  return labels[placement];
}

function submissionLabel(type: CourseTask["submission_type"]) {
  const labels: Record<CourseTask["submission_type"], string> = {
    text: "Jawaban teks",
    file: "Upload file karya",
    link: "Tautan karya",
    text_and_file: "Teks dan file karya",
  };
  return labels[type];
}

function inputClass() {
  return "mt-1.5 h-12 w-full rounded-xl border-0 bg-[#F7F6FC] px-4 text-sm font-normal text-[#1B1730] outline-none transition placeholder:text-sm placeholder:font-normal placeholder:text-[#9A929F] focus:bg-white focus:ring-2 focus:ring-[#8B5CF6]/25";
}

function labelClass() {
  return "mb-2 block text-sm font-medium leading-5 text-slate-700";
}

export default function TaskManager({
  courses,
  userId,
  initialError,
}: {
  courses: TaskCourseOption[];
  userId: string;
  initialError: string | null;
}) {
  const confirmDialog = useConfirmDialog();
  const supabase = useMemo(() => createClient(), []);
  const [selectedCourseId, setSelectedCourseId] = useState(courses[0]?.id ?? "");
  const [sections, setSections] = useState<SectionRow[]>([]);
  const [lessons, setLessons] = useState<LessonRow[]>([]);
  const [tasks, setTasks] = useState<CourseTask[]>([]);
  const [finalTaskId, setFinalTaskId] = useState<string | null>(null);
  const [certificateSettings, setCertificateSettings] = useState<CertificateSettingsRow | null>(null);
  const [settingsWarning, setSettingsWarning] = useState("");
  const [finalTaskModalOpen, setFinalTaskModalOpen] = useState(false);
  const [pendingFinalTaskId, setPendingFinalTaskId] = useState("");
  const [savingFinalTask, setSavingFinalTask] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState(initialError ?? "");
  const [success, setSuccess] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [form, setForm] = useState<TaskFormState>(emptyForm);

  const selectedCourse = courses.find((course) => course.id === selectedCourseId) ?? null;
  const selectedFinalTask = tasks.find((task) => task.id === finalTaskId) ?? null;
  const publishedRequiredTasks = tasks.filter((task) => task.status === "published" && task.is_required);
  const selectedFinalTaskIsValid = Boolean(selectedFinalTask && selectedFinalTask.status === "published" && selectedFinalTask.is_required);
  const selectedSectionLessons = useMemo(
    () => lessons
      .filter((lesson) => lesson.section_id === form.section_id)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),
    [lessons, form.section_id]
  );

  const requestRef = useRef(0);
  const optionRequestRef = useRef(0);
  const courseRef = useRef(selectedCourseId);
  courseRef.current = selectedCourseId;
  const loadData = useCallback(async () => {
    const requestId = ++requestRef.current;
    ++optionRequestRef.current;
    if (!selectedCourseId) {
      setSections([]);
      setLessons([]);
      setTasks([]);
      setFinalTaskId(null);
      setCertificateSettings(null);
      setSettingsWarning("");
      setFinalTaskModalOpen(false);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const [sectionResult, taskResult, settingsResult] = await Promise.all([
        supabase.rpc("material_task_options", { p_course_id: selectedCourseId }),
        supabase
          .from("course_tasks")
          .select("*")
          .eq("course_id", selectedCourseId)
          .order("created_at", { ascending: false }),
        (supabase as any)
          .from("course_certificate_settings")
          .select("*")
          .eq("course_id", selectedCourseId)
          .maybeSingle(),
      ]);

      if (requestId !== requestRef.current || courseRef.current !== selectedCourseId) return;
      if (sectionResult.error) throw sectionResult.error;
      if (taskResult.error) throw taskResult.error;

      // Pengaturan sertifikat hanya dipakai untuk penanda visual.
      // Jika belum tersedia, daftar tugas tetap dapat dimuat.
      if (settingsResult.error) {
        setFinalTaskId(null);
        setCertificateSettings(null);
        setSettingsWarning(`Pengaturan sertifikat tidak dapat dimuat: ${settingsResult.error.message}`);
      } else {
        const loadedSettings = (settingsResult.data ?? null) as CertificateSettingsRow | null;
        setCertificateSettings(loadedSettings);
        setFinalTaskId(loadedSettings?.final_task_id ?? null);
        setSettingsWarning("");
      }

      const curriculum = sectionResult.data as { sections: SectionRow[]; lessons: LessonRow[] } | null;
      setSections(curriculum?.sections ?? []);
      setLessons(curriculum?.lessons ?? []);
      setTasks((taskResult.data ?? []) as CourseTask[]);
    } catch (err) {
      if (requestId !== requestRef.current || courseRef.current !== selectedCourseId) return;
      setError(materialError(err, "Gagal memuat data tugas."));
      setSections([]);
      setLessons([]);
      setTasks([]);
      setFinalTaskId(null);
      setCertificateSettings(null);
    } finally {
      if (requestId === requestRef.current && courseRef.current === selectedCourseId) setLoading(false);
    }
  }, [selectedCourseId, supabase]);

  useEffect(() => {
    void loadData();
    return () => { ++requestRef.current; ++optionRequestRef.current; };
  }, [loadData]);

  const refreshCurriculum = async () => {
    if (!selectedCourseId) return;
    const requestId = ++optionRequestRef.current;
    const response = await supabase.rpc("material_task_options", { p_course_id: selectedCourseId });
    const { data, error: optionError } = response;
    if (requestId !== optionRequestRef.current || courseRef.current !== selectedCourseId) return;
    if (optionError) {
      if (isMaterialAccessError(optionError)) { setSections([]); setLessons([]); setTasks([]); setError(optionError.message); }
      return;
    }
    const curriculum = data as { sections: SectionRow[]; lessons: LessonRow[] } | null;
    if (curriculum) { setSections(curriculum.sections ?? []); setLessons(curriculum.lessons ?? []); }
  };
  useMaterialAutoSync(selectedCourseId, loading || saving || formOpen || Boolean(deletingId), refreshCurriculum);

  function openCreateForm(sectionId?: string) {
    setEditingTaskId(null);
    setForm({
      ...emptyForm,
      section_id: sectionId ?? sections[0]?.id ?? "",
    });
    setFormOpen(true);
    setError("");
    setSuccess("");
  }

  function openEditForm(task: CourseTask) {
    setEditingTaskId(task.id);
    setForm({
      title: task.title,
      description: task.description ?? "",
      instructions: task.instructions,
      section_id: task.section_id,
      placement: task.placement,
      anchor_lesson_id: task.anchor_lesson_id ?? "",
      position: String(task.position ?? 0),
      submission_type: task.submission_type,
      reference_url: task.reference_url ?? "",
      reference_label: task.reference_label ?? "Buka Referensi",
      due_at: toDateTimeLocal(task.due_at),
      max_score: String(task.max_score ?? 100),
      is_required: task.is_required,
      allow_late_submission: task.allow_late_submission,
      status: task.status,
    });
    setFormOpen(true);
    setError("");
    setSuccess("");
  }

  function closeForm() {
    if (saving) return;
    setFormOpen(false);
    setEditingTaskId(null);
    setForm(emptyForm);
  }

  async function handleSaveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCourseId) {
      setError("Pilih kelas terlebih dahulu.");
      return;
    }

    const title = form.title.trim();
    const instructions = normalizeTaskRichText(form.instructions);
    const maxScore = Number(form.max_score);
    const position = Number(form.position);
    const needsAnchor = form.placement === "before_lesson" || form.placement === "after_lesson";

    if (!title || !hasTaskRichTextContent(instructions)) {
      setError("Judul dan instruksi tugas wajib diisi.");
      return;
    }
    if (!form.section_id) {
      setError("Pilih Bab tempat tugas akan ditampilkan.");
      return;
    }
    if (needsAnchor && !form.anchor_lesson_id) {
      setError("Pilih materi inti sebagai titik penempatan tugas.");
      return;
    }
    if (!Number.isFinite(maxScore) || maxScore <= 0) {
      setError("Nilai maksimal harus lebih besar dari 0.");
      return;
    }
    if (!Number.isSafeInteger(position) || position < 0) {
      setError("Urutan tugas harus berupa angka bulat 0 atau lebih.");
      return;
    }
    if (form.reference_url.trim()) {
      try {
        const parsed = new URL(form.reference_url.trim());
        if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error();
      } catch {
        setError("Tautan referensi harus menggunakan URL http atau https yang valid.");
        return;
      }
    }

    setSaving(true);
    setError("");
    setSuccess("");

    const payload = {
      course_id: selectedCourseId,
      section_id: form.section_id,
      anchor_lesson_id: needsAnchor ? form.anchor_lesson_id : null,
      placement: form.placement,
      position,
      title,
      description: form.description.trim() || null,
      instructions,
      submission_type: form.submission_type,
      reference_url: form.reference_url.trim() || null,
      reference_label: form.reference_url.trim()
        ? (form.reference_label.trim() || "Buka Referensi").slice(0, 60)
        : null,
      due_at: form.due_at ? new Date(form.due_at).toISOString() : null,
      max_score: maxScore,
      is_required: form.is_required,
      allow_late_submission: form.allow_late_submission,
      status: form.status,
      updated_at: new Date().toISOString(),
    };

    try {
      if (editingTaskId) {
        const { error: updateError } = await supabase
          .from("course_tasks")
          .update(payload)
          .eq("id", editingTaskId)
          .eq("course_id", selectedCourseId);
        if (updateError) throw updateError;
        setSuccess("Tugas berhasil diperbarui.");
      } else {
        const { error: insertError } = await supabase
          .from("course_tasks")
          .insert({ ...payload, created_by: userId });
        if (insertError) throw insertError;
        setSuccess("Tugas berhasil dibuat.");
      }

      setFormOpen(false);
      setEditingTaskId(null);
      setForm(emptyForm);
      await loadData();
    } catch (err) {
      setError(materialError(err, "Gagal menyimpan tugas."));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteTask(task: CourseTask) {
    const confirmed = await confirmDialog({
      title: "Hapus Tugas?",
      message: `Hapus tugas "${task.title}" beserta data pengumpulannya?`,
      confirmLabel: "Ya, hapus tugas",
      variant: "danger",
    });
    if (!confirmed) return;

    setDeletingId(task.id);
    setError("");
    setSuccess("");
    try {
      const { error: deleteError } = await supabase
        .from("course_tasks")
        .delete()
        .eq("id", task.id)
        .eq("course_id", selectedCourseId);
      if (deleteError) throw deleteError;
      setSuccess("Tugas berhasil dihapus.");
      await loadData();
    } catch (err) {
      setError(materialError(err, "Gagal menghapus tugas."));
    } finally {
      setDeletingId(null);
    }
  }

  function openFinalTaskModal() {
    setPendingFinalTaskId(finalTaskId ?? "");
    setFinalTaskModalOpen(true);
    setError("");
    setSuccess("");
  }

  async function saveFinalTaskSelection() {
    if (!selectedCourseId) return;
    if (settingsWarning) {
      setError("Pengaturan sertifikat belum berhasil dimuat. Muat ulang halaman sebelum mengubah Tugas Akhir.");
      return;
    }

    const chosenTask = tasks.find((task) => task.id === pendingFinalTaskId) ?? null;
    if (pendingFinalTaskId && (!chosenTask || chosenTask.status !== "published" || !chosenTask.is_required)) {
      setError("Tugas Akhir harus berupa tugas wajib yang sudah dipublikasikan pada kelas ini.");
      return;
    }
    if (certificateSettings?.enabled && !pendingFinalTaskId) {
      setError("Sertifikat kelas sedang aktif. Pilih Tugas Akhir sebelum menyimpan perubahan.");
      return;
    }

    setSavingFinalTask(true);
    setError("");
    setSuccess("");
    const current = certificateSettings;
    const { error: saveError } = await (supabase as any).rpc("admin_save_course_certificate_template_settings", {
      p_course_id: selectedCourseId,
      p_enabled: current?.enabled ?? false,
      p_passing_score: Number(current?.passing_score ?? 75),
      p_final_task_id: pendingFinalTaskId || null,
      p_issuer_name: current?.issuer_name?.trim() || "Kiki Creator Class",
      p_issuer_title: current?.issuer_title?.trim() || "Penyelenggara",
      p_signature_name: current?.signature_name?.trim() || null,
      p_template_path: current?.template_path ?? null,
      p_template_mime_type: current?.template_mime_type ?? null,
      p_template_width: current?.template_width == null ? null : Number(current.template_width),
      p_template_height: current?.template_height == null ? null : Number(current.template_height),
      p_name_box_x: Number(current?.name_box_x ?? 0.22),
      p_name_box_y: Number(current?.name_box_y ?? 0.39),
      p_name_box_width: Number(current?.name_box_width ?? 0.56),
      p_name_box_height: Number(current?.name_box_height ?? 0.15),
      p_name_font_min_size: Number(current?.name_font_min_size ?? 16),
      p_name_font_max_size: Number(current?.name_font_max_size ?? 42),
      p_name_font_color: current?.name_font_color || "#30204A",
      p_name_font_bold: current?.name_font_bold ?? true,
      p_name_font_family: current?.name_font_family || "Helvetica",
    });

    if (saveError) {
      setError(saveError.message || "Tugas Akhir gagal disimpan.");
      setSavingFinalTask(false);
      return;
    }

    const updatedSettings: CertificateSettingsRow = {
      course_id: selectedCourseId,
      enabled: current?.enabled ?? false,
      passing_score: current?.passing_score ?? 75,
      final_task_id: pendingFinalTaskId || null,
      issuer_name: current?.issuer_name || "Kiki Creator Class",
      issuer_title: current?.issuer_title || "Penyelenggara",
      signature_name: current?.signature_name ?? null,
      template_path: current?.template_path ?? null,
      template_mime_type: current?.template_mime_type ?? null,
      template_width: current?.template_width ?? null,
      template_height: current?.template_height ?? null,
      name_box_x: current?.name_box_x ?? 0.22,
      name_box_y: current?.name_box_y ?? 0.39,
      name_box_width: current?.name_box_width ?? 0.56,
      name_box_height: current?.name_box_height ?? 0.15,
      name_font_min_size: current?.name_font_min_size ?? 16,
      name_font_max_size: current?.name_font_max_size ?? 42,
      name_font_color: current?.name_font_color || "#30204A",
      name_font_bold: current?.name_font_bold ?? true,
      name_font_family: current?.name_font_family || "Helvetica",
    };
    setCertificateSettings(updatedSettings);
    setFinalTaskId(pendingFinalTaskId || null);
    setFinalTaskModalOpen(false);
    setSuccess(pendingFinalTaskId
      ? current?.enabled
        ? `Tugas Akhir berhasil ditetapkan: ${chosenTask?.title ?? "tugas terpilih"}.`
        : `Tugas Akhir berhasil ditetapkan: ${chosenTask?.title ?? "tugas terpilih"}. Catatan: penerbitan sertifikat masih nonaktif. Aktifkan di menu Sertifikat & Kelulusan agar peserta dapat mengajukan sertifikat.`
      : "Penetapan Tugas Akhir berhasil dikosongkan.");
    setSavingFinalTask(false);
  }

  const publishedCount = tasks.filter((task) => task.status === "published").length;
  const draftCount = tasks.length - publishedCount;
  return (
    <div className="space-y-5">
        <AdminTaskTabs active="tasks" />
        {error && <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
        {success && <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{success}</div>}

        <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 flex-1">
              <label className="text-sm font-medium text-slate-700" htmlFor="task-course">Pilih kelas</label>
              <select id="task-course" value={selectedCourseId} onChange={(event) => { ++requestRef.current; ++optionRequestRef.current; setSections([]); setLessons([]); setTasks([]); setLoading(true); setSelectedCourseId(event.target.value); setFormOpen(false); }} disabled={saving || Boolean(deletingId) || savingFinalTask} className={inputClass()}>
                {courses.length === 0 && <option value="">Belum ada kelas</option>}
                {courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/admin/materi" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 text-[12px] font-semibold text-slate-600 transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-800">
                <Layers3 size={15} /> Atur Bab & Materi
              </Link>
              <button type="button" onClick={() => openCreateForm()} disabled={!selectedCourseId || sections.length === 0} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#6D28D9] px-4 text-[12px] font-semibold text-white transition hover:bg-[#5B21B6] disabled:cursor-not-allowed disabled:opacity-50">
                <Plus size={16} /> Buat Tugas
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Total tugas</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{tasks.length}</p>
            </div>
            <div className="rounded-2xl bg-emerald-50 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">Dipublikasikan</p>
              <p className="mt-1 text-2xl font-bold text-emerald-800">{publishedCount}</p>
            </div>
            <div className="rounded-2xl bg-amber-50 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-700">Draft</p>
              <p className="mt-1 text-2xl font-bold text-amber-800">{draftCount}</p>
            </div>
          </div>
        </section>

        {formOpen && (
          <section className="mt-5 rounded-3xl border border-violet-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-violet-700">Pengaturan tugas</p>
                <h2 className="mt-1 text-lg font-bold text-slate-900">{editingTaskId ? "Edit tugas" : "Buat tugas baru"}</h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">Tentukan instruksi, bentuk pengumpulan, dan posisi tugas di dalam kurikulum.</p>
              </div>
              <button type="button" onClick={closeForm} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50" aria-label="Tutup form"><X size={17} /></button>
            </div>

            <form onSubmit={handleSaveTask} className="mt-5 space-y-5">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className={labelClass()}>Judul tugas *
                  <input required maxLength={180} value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} className={inputClass()} placeholder="Contoh: Praktik Membuat Poster" />
                </label>
                <label className={labelClass()}>Bab tempat tugas *
                  <select required value={form.section_id} onChange={(event) => setForm((current) => ({ ...current, section_id: event.target.value, anchor_lesson_id: "" }))} className={inputClass()}>
                    <option value="">Pilih Bab</option>
                    {sections.map((section, index) => <option key={section.id} value={section.id}>Bab {index + 1} · {section.title}</option>)}
                  </select>
                </label>
              </div>

              <label className={labelClass()}>Deskripsi singkat
                <textarea rows={2} maxLength={1000} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} className="mt-1.5 min-h-[88px] w-full resize-y rounded-xl border-0 bg-[#F7F6FC] px-4 py-3 text-sm font-normal leading-6 text-[#1B1730] outline-none placeholder:text-sm placeholder:font-normal placeholder:text-[#9A929F] focus:bg-white focus:ring-2 focus:ring-[#8B5CF6]/25" placeholder="Gambaran singkat tugas untuk peserta." />
              </label>

              <div>
                <label className={labelClass()}>Instruksi pengerjaan *</label>
                <TaskRichTextEditor
                  value={form.instructions}
                  onChange={(value) => setForm((current) => ({ ...current, instructions: value }))}
                />
                <p className="mt-2 text-[10px] leading-5 text-slate-400">Gunakan toolbar untuk membuat judul, paragraf, bullet, dan penomoran. Format akan dipertahankan saat tugas diedit kembali.</p>
              </div>

              <div className="rounded-2xl border border-violet-100 bg-violet-50/50 p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-violet-900"><BookOpen size={17} /> Posisi tugas dalam pembelajaran</div>
                <p className="mt-1 text-xs leading-5 text-slate-600">Tugas akan muncul di ruang belajar peserta sesuai posisi yang dipilih.</p>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className={labelClass()}>Tampilkan tugas
                    <select value={form.placement} onChange={(event) => setForm((current) => ({ ...current, placement: event.target.value as TaskFormState["placement"], anchor_lesson_id: "" }))} className={inputClass()}>
                      <option value="section_start">Di awal Bab</option>
                      <option value="before_lesson">Sebelum materi tertentu</option>
                      <option value="after_lesson">Sesudah materi tertentu</option>
                      <option value="section_end">Di akhir Bab</option>
                    </select>
                  </label>
                  {(form.placement === "before_lesson" || form.placement === "after_lesson") && (
                    <label className={labelClass()}>Pilih materi inti *
                      <select required value={form.anchor_lesson_id} onChange={(event) => setForm((current) => ({ ...current, anchor_lesson_id: event.target.value }))} className={inputClass()}>
                        <option value="">Pilih materi</option>
                        {selectedSectionLessons.map((lesson, index) => <option key={lesson.id} value={lesson.id}>Materi {index + 1} · {lesson.title}{lesson.status !== "published" ? " (Draft)" : ""}</option>)}
                      </select>
                    </label>
                  )}
                  <label className={labelClass()}>Urutan pada posisi yang sama
                    <input type="number" min="0" step="1" value={form.position} onChange={(event) => setForm((current) => ({ ...current, position: event.target.value }))} className={inputClass()} />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <label className={labelClass()}>Bentuk pengumpulan
                  <select value={form.submission_type} onChange={(event) => setForm((current) => ({ ...current, submission_type: event.target.value as TaskFormState["submission_type"] }))} className={inputClass()}>
                    <option value="text">Jawaban teks</option>
                    <option value="file">Upload file karya</option>
                    <option value="link">Tautan karya</option>
                    <option value="text_and_file">Teks dan file karya</option>
                  </select>
                </label>
                <label className={labelClass()}>Nilai maksimal
                  <input type="number" min="1" step="0.01" value={form.max_score} onChange={(event) => setForm((current) => ({ ...current, max_score: event.target.value }))} className={inputClass()} />
                </label>
                <label className={labelClass()}>Tenggat pengumpulan
                  <input type="datetime-local" value={form.due_at} onChange={(event) => setForm((current) => ({ ...current, due_at: event.target.value }))} className={inputClass()} />
                </label>
                <label className={labelClass()}>Status tugas
                  <select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as TaskFormState["status"] }))} className={inputClass()}>
                    <option value="draft">Draft · Belum terlihat peserta</option>
                    <option value="published">Publikasikan · Terlihat peserta</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className={labelClass()}>URL referensi (opsional)
                  <input type="url" value={form.reference_url} onChange={(event) => setForm((current) => ({ ...current, reference_url: event.target.value }))} className={inputClass()} placeholder="https://..." />
                </label>
                <label className={labelClass()}>Teks tombol referensi (opsional)
                  <input type="text" maxLength={60} value={form.reference_label} onChange={(event) => setForm((current) => ({ ...current, reference_label: event.target.value }))} className={inputClass()} placeholder="Contoh: Buka Referensi" />
                </label>
              </div>
              <p className="-mt-2 text-[10px] leading-5 text-slate-400">Jika URL diisi, peserta akan melihatnya sebagai tombol dengan teks yang kamu tentukan.</p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
                  <input type="checkbox" checked={form.is_required} onChange={(event) => setForm((current) => ({ ...current, is_required: event.target.checked }))} className="mt-0.5 h-4 w-4 accent-violet-700" />
                  <span><span className="block text-xs font-bold text-slate-800">Tugas wajib</span><span className="mt-1 block text-[11px] leading-5 text-slate-500">Peserta diharapkan mengumpulkan tugas ini.</span></span>
                </label>
                <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
                  <input type="checkbox" checked={form.allow_late_submission} onChange={(event) => setForm((current) => ({ ...current, allow_late_submission: event.target.checked }))} className="mt-0.5 h-4 w-4 accent-violet-700" />
                  <span><span className="block text-xs font-bold text-slate-800">Izinkan terlambat</span><span className="mt-1 block text-[11px] leading-5 text-slate-500">Peserta tetap dapat mengumpulkan setelah tenggat.</span></span>
                </label>
              </div>

              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button type="button" onClick={closeForm} disabled={saving} className="h-11 rounded-xl border border-slate-200 px-5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">Batal</button>
                <button type="submit" disabled={saving} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#6D28D9] px-5 text-sm font-semibold text-white hover:bg-[#5B21B6] disabled:opacity-60">
                  {saving ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
                  {saving ? "Menyimpan..." : editingTaskId ? "Simpan Perubahan" : "Simpan Tugas"}
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="mt-5">
          <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-violet-700">Daftar tugas</p>
                <h2 className="mt-1 text-lg font-bold text-slate-900">{selectedCourse?.title ?? "Pilih kelas"}</h2>
              </div>
              <button type="button" onClick={() => void loadData()} disabled={loading} className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 px-4 text-[12px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Muat ulang</button>
            </div>

            <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-violet-100 bg-violet-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-violet-700">Penetapan Tugas Akhir</p>
                {selectedFinalTask && selectedFinalTaskIsValid ? (
                  <p className="mt-1 text-xs font-semibold text-violet-950">Tugas Akhir kelas ini: {selectedFinalTask.title}</p>
                ) : finalTaskId ? (
                  <p className="mt-1 text-xs text-amber-800">Tugas yang sebelumnya dipilih tidak lagi berstatus wajib dan dipublikasikan. Pilih ulang Tugas Akhir.</p>
                ) : (
                  <p className="mt-1 text-xs text-slate-600">Belum ada Tugas Akhir. Klik tombol di samping untuk memilih tugas wajib yang sudah dipublikasikan.</p>
                )}
                {settingsWarning && <p className="mt-1 text-[10px] text-rose-700">{settingsWarning}</p>}
              </div>
              <button type="button" onClick={openFinalTaskModal} disabled={Boolean(settingsWarning) || !selectedCourseId} className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-violet-200 bg-white px-3 text-[10px] font-bold text-violet-800 hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-50">{selectedFinalTaskIsValid ? "Ubah Tugas Akhir" : "Pilih Tugas Akhir"}</button>
            </div>

            {finalTaskModalOpen && (
              <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingFinalTask) setFinalTaskModalOpen(false); }}>
                <section role="dialog" aria-modal="true" aria-labelledby="final-task-dialog-title" className="w-full max-w-xl rounded-3xl bg-white p-5 shadow-2xl sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-violet-700">Pengaturan kelas</p>
                      <h3 id="final-task-dialog-title" className="mt-1 text-lg font-bold text-slate-900">Pilih Tugas Akhir</h3>
                      <p className="mt-1 text-xs leading-5 text-slate-500">{selectedCourse?.title}. Pilih satu tugas wajib yang sudah dipublikasikan. Tugas ini akan menjadi syarat terakhir sebelum peserta mengajukan persetujuan kelulusan.</p>
                    </div>
                    <button type="button" onClick={() => setFinalTaskModalOpen(false)} disabled={savingFinalTask} aria-label="Tutup" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-50"><X size={16} /></button>
                  </div>

                  {publishedRequiredTasks.length > 0 ? (
                    <div className="mt-5 space-y-2">
                      <label htmlFor="final-task-choice" className="block text-xs font-bold text-slate-700">Tugas yang ditetapkan</label>
                      <select id="final-task-choice" value={pendingFinalTaskId} onChange={(event) => setPendingFinalTaskId(event.target.value)} className={inputClass()}>
                        <option value="">Belum ditentukan</option>
                        {publishedRequiredTasks.map((task) => {
                          const section = sections.find((item) => item.id === task.section_id);
                          return <option key={task.id} value={task.id}>{task.title}{section ? ` · ${section.title}` : ""} · Maks. {task.max_score}</option>;
                        })}
                      </select>
                      <p className="text-[10px] leading-5 text-slate-500">Tugas draft atau tugas yang tidak wajib tidak dapat dipilih. Tugas wajib lainnya tetap dihitung sebagai Tugas Bab.</p>
                    </div>
                  ) : (
                    <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900">Belum ada tugas wajib yang dipublikasikan pada kelas ini. Buat tugas di halaman ini, centang <strong>Tugas wajib</strong>, lalu ubah statusnya menjadi <strong>Dipublikasikan</strong>.</div>
                  )}

                  <div className="mt-5 rounded-xl bg-violet-50 px-4 py-3 text-[10px] leading-5 text-violet-900">Perubahan ini hanya mengubah penetapan Tugas Akhir. Pengaturan template sertifikat, nama penerbit, posisi nama, dan nilai minimum yang sudah ada akan tetap dipertahankan.</div>
                  {error && <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
                  <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <button type="button" onClick={() => setFinalTaskModalOpen(false)} disabled={savingFinalTask} className="h-10 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50">Batal</button>
                    <button type="button" onClick={() => void saveFinalTaskSelection()} disabled={savingFinalTask || publishedRequiredTasks.length === 0 || (certificateSettings?.enabled === true && !pendingFinalTaskId)} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-violet-800 px-5 text-xs font-bold text-white hover:bg-violet-900 disabled:cursor-not-allowed disabled:opacity-50">{savingFinalTask ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}{savingFinalTask ? "Menyimpan..." : "Simpan Tugas Akhir"}</button>
                  </div>
                </section>
              </div>
            )}

            {loading ? (
              <div className="flex min-h-56 flex-col items-center justify-center text-center text-slate-500"><RefreshCw size={25} className="animate-spin text-violet-600" /><p className="mt-3 text-sm font-semibold">Memuat daftar tugas...</p></div>
            ) : courses.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-dashed border-slate-200 p-8 text-center"><BookOpen className="mx-auto text-slate-400" size={30} /><p className="mt-3 text-sm font-bold text-slate-800">Belum ada kelas</p><p className="mt-1 text-xs text-slate-500">Buat kelas terlebih dahulu sebelum membuat tugas.</p></div>
            ) : sections.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-dashed border-slate-200 p-8 text-center"><Layers3 className="mx-auto text-slate-400" size={30} /><p className="mt-3 text-sm font-bold text-slate-800">Bab belum tersedia</p><p className="mt-1 text-xs text-slate-500">Tambahkan Bab dan materi melalui Manajemen Materi terlebih dahulu.</p><Link href="/admin/materi" className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-[#6D28D9] px-4 text-[12px] font-semibold text-white"><Plus size={14} /> Buka Manajemen Materi</Link></div>
            ) : tasks.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-dashed border-violet-200 bg-violet-50/40 p-8 text-center"><ClipboardList className="mx-auto text-violet-600" size={32} /><p className="mt-3 text-sm font-bold text-slate-800">Belum ada tugas di kelas ini</p><p className="mt-1 text-xs leading-5 text-slate-500">Buat tugas pertama dan tentukan letaknya di dalam kurikulum.</p><button type="button" onClick={() => openCreateForm()} className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-[#6D28D9] px-4 text-[12px] font-semibold text-white"><Plus size={14} /> Buat Tugas</button></div>
            ) : (
              <div className="mt-5 space-y-5">
                {sections.map((section, sectionIndex) => {
                  const sectionTasks = tasks
                    .filter((task) => task.section_id === section.id)
                    .sort((a, b) => {
                      const order: Record<CourseTask["placement"], number> = { section_start: 0, before_lesson: 1, after_lesson: 2, section_end: 3 };
                      return order[a.placement] - order[b.placement] || a.position - b.position;
                    });
                  if (sectionTasks.length === 0) return null;
                  return (
                    <div key={section.id}>
                      <div className="mb-2 flex items-center justify-between gap-2"><div><p className="text-[10px] font-bold uppercase tracking-wider text-violet-700">Bab {sectionIndex + 1}</p><h3 className="mt-0.5 text-sm font-bold text-slate-800">{section.title}</h3></div><button type="button" onClick={() => openCreateForm(section.id)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-violet-200 px-4 text-[12px] font-semibold text-violet-800 hover:bg-violet-50"><Plus size={14} /> Tambah tugas</button></div>
                      <div className="space-y-2">
                        {sectionTasks.map((task) => {
                          const anchor = lessons.find((lesson) => lesson.id === task.anchor_lesson_id);
                          return (
                            <article key={task.id} className="rounded-2xl border border-slate-200 p-3 sm:p-4">
                              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700"><FileText size={19} /></div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2"><h4 className="text-sm font-bold text-slate-900">{task.title}</h4>{task.id === finalTaskId && <span className="rounded-full bg-violet-100 px-2 py-1 text-[9px] font-extrabold tracking-wide text-violet-800">TUGAS AKHIR</span>}<span className={`rounded-full px-2 py-1 text-[9px] font-bold ${task.status === "published" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{task.status === "published" ? "Dipublikasikan" : "Draft"}</span></div>
                                  <p className="mt-1 text-xs leading-5 text-slate-500">{task.description || task.instructions}</p>
                                  <div className="mt-2 flex flex-wrap gap-1.5"><span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600">{placementLabel(task.placement)}{anchor ? ` · ${anchor.title}` : ""}</span><span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600">{submissionLabel(task.submission_type)}</span><span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600">Maks. {task.max_score}</span><span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600"><CalendarClock size={11} className="mr-1 inline" />{formatDate(task.due_at)}</span></div>
                                </div>
                                <div className="flex shrink-0 items-center gap-2 sm:flex-col"><button type="button" onClick={() => openEditForm(task)} aria-label={`Edit tugas ${task.title}`} title="Edit tugas" className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-800"><Pencil size={15} /></button><button type="button" onClick={() => void handleDeleteTask(task)} disabled={deletingId === task.id} aria-label={`Hapus tugas ${task.title}`} title="Hapus tugas" className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-100 text-rose-600 transition hover:bg-rose-50 disabled:opacity-50">{deletingId === task.id ? <RefreshCw size={14} className="animate-spin" /> : <Trash2 size={15} />}</button></div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                {tasks.some((task) => !sections.some((section) => section.id === task.section_id)) && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Ada tugas yang terhubung ke Bab yang sudah tidak tersedia. Periksa kembali struktur kurikulum kelas.</p>}
              </div>
            )}
          </div>
        </section>
    </div>
  );
}
