"use client";

import { useConfirmDialog } from "@/components/ui/confirm-dialog-provider";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { createClient } from "@/lib/supabase/client";
import {
  readMaterialWorkspace, writeMaterialWorkspace, sweepUnusedMaterialFiles,
  useMaterialAutoSync, isMaterialAccessError, isMaterialConflict, type MaterialAction, type MaterialEdit,
} from "@/lib/materials/material-workspace";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  File,
  FileText,
  Eye,
  ExternalLink,
  Image as ImageIcon,
  Layers3,
  Link2,
  MoreHorizontal,
  ListPlus,
  Music,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  Trash2,
  Type,
  Video,
  X,
} from "lucide-react";

export type MentorCourseOption = {
  id: string;
  title: string;
  slug: string;
  status: string;
  cover_image_url: string | null;
};

type Section = {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  position: number;
  created_at: string;
};

type LessonContentKind = "video" | "text" | "link" | "pdf" | "info";

type Lesson = {
  id: string;
  section_id: string;
  title: string;
  content: string | null;
  video_provider: string | null;
  video_url: string | null;
  resource_path: string | null;
  duration_minutes: number | null;
  is_preview: boolean | null;
  status: string;
  position: number;
  created_at: string;
  updated_at: string;
};

type ContentType = "text" | "tiktok" | "youtube" | "image" | "pdf" | "audio" | "link" | "callout";

type MiniContent = {
  id: string;
  lesson_id: string;
  title: string;
  content_type: ContentType;
  body: string | null;
  media_url: string | null;
  resource_path: string | null;
  link_url: string | null;
  link_label: string | null;
  settings: Record<string, unknown> | null;
  position: number;
  status: string;
  created_at?: string;
  updated_at?: string;
};

type ChapterLesson = Lesson & { contents: MiniContent[] };
type ChapterPayload = { section: Section; lessons: ChapterLesson[] };

type LegacyChapterDraft = {
  id: string;
  title: string;
  updated_at: string;
};

type PublicationStatus = "draft" | "published";

function createEntityId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function getLessonContentKind(provider: string | null | undefined): LessonContentKind {
  const value = (provider ?? "").toLowerCase();
  return (["text", "link", "pdf", "info"] as const).includes(value as never)
    ? (value as LessonContentKind)
    : "video";
}

function lessonContentKindLabel(kind: LessonContentKind) {
  const labels: Record<LessonContentKind, string> = {
    video: "Video Pembelajaran",
    text: "Materi Teks",
    link: "Link Eksternal",
    pdf: "Dokumen PDF",
    info: "Informasi",
  };
  return labels[kind];
}

function sanitizeLessonFileName(fileName: string) {
  return fileName.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "materi.pdf";
}

const contentTypes: { value: ContentType; label: string }[] = [
  { value: "text", label: "Teks" },
  { value: "tiktok", label: "Video TikTok" },
  { value: "youtube", label: "Video YouTube" },
  { value: "image", label: "Gambar" },
  { value: "pdf", label: "PDF / Dokumen" },
  { value: "audio", label: "Audio" },
  { value: "link", label: "Tautan" },
  { value: "callout", label: "Catatan penting" },
];

const inputClass =
  "mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-normal text-slate-800 outline-none transition placeholder:text-sm placeholder:font-normal placeholder:text-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-100";
const labelClass = "block text-sm font-medium leading-5 text-slate-700";

function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") return error.message;
  return "Terjadi kesalahan. Coba kembali.";
}

function contentIcon(type: ContentType) {
  const Icon = {
    text: Type,
    tiktok: Video,
    youtube: PlayCircle,
    image: ImageIcon,
    pdf: File,
    audio: Music,
    link: Link2,
    callout: FileText,
  }[type];
  return <Icon size={15} />;
}

function getPreviewEmbedUrl(value: string | null, provider: string) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (provider === "youtube") {
      const id = url.hostname.includes("youtu.be")
        ? url.pathname.split("/").filter(Boolean)[0]
        : url.searchParams.get("v") || url.pathname.match(/\/(?:embed|shorts)\/([^/?]+)/)?.[1];
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    if (provider === "vimeo") {
      const id = url.pathname.split("/").filter(Boolean).pop();
      return id && /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : null;
    }
  } catch {
    return null;
  }
  return null;
}

function getTikTokPreviewUrl(value: string | null) {
  if (!value) return null;
  const id = value.match(/\/video\/(\d+)/)?.[1];
  return id ? `https://www.tiktok.com/embed/v2/${id}` : null;
}

const NEW_MATERIAL_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function isNewMaterial(
  createdAt: string | null | undefined,
  now: number | null,
) {
  if (now === null || !createdAt) return false;
  const createdAtMs = Date.parse(createdAt);
  return (
    Number.isFinite(createdAtMs) &&
    createdAtMs <= now &&
    now - createdAtMs <= NEW_MATERIAL_WINDOW_MS
  );
}

function sortByPosition<T extends { position: number; created_at?: string; id: string }>(items: T[]) {
  return [...items].sort((a, b) =>
    a.position - b.position ||
    String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")) ||
    a.id.localeCompare(b.id),
  );
}

export default function MentorContentManager({
  courses,
  initialCourseId,
  initialError,
}: {
  courses: MentorCourseOption[];
  initialCourseId: string;
  initialError: string | null;
}) {
  const confirmDialog = useConfirmDialog();
  const supabase = useMemo(() => createClient(), []);
  const [courseId, setCourseId] = useState(initialCourseId);
  const [sections, setSections] = useState<Section[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [contents, setContents] = useState<MiniContent[]>([]);
  const [legacyDrafts, setLegacyDrafts] = useState<LegacyChapterDraft[]>([]);
  const loadRequest = useRef(0);
  const revisionRef = useRef("");
  const [workspaceRevision, setWorkspaceRevision] = useState("");
  const activeEnrollmentsRef = useRef(0);
  const sectionEditRef = useRef<MaterialEdit<Section>>({ revision: "", row: null });
  const lessonEditRef = useRef<MaterialEdit<Lesson>>({ revision: "", row: null });
  const contentEditRef = useRef<MaterialEdit<MiniContent>>({ revision: "", row: null });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [clientNow, setClientNow] = useState<number | null>(null);
  const [error, setError] = useState(initialError ?? "");
  const [notice, setNotice] = useState("");
  const [openSectionMenuId, setOpenSectionMenuId] = useState<string | null>(null);
  const sectionActionsRef = useRef<HTMLDivElement | null>(null);
  const [previewPayload, setPreviewPayload] = useState<ChapterPayload | null>(null);
  const [previewLessonId, setPreviewLessonId] = useState("");
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [previewLoading, setPreviewLoading] = useState(false);

  const [sectionEditor, setSectionEditor] = useState(false);
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [sectionTitle, setSectionTitle] = useState("");
  const [sectionDescription, setSectionDescription] = useState("");

  const [lessonEditor, setLessonEditor] = useState(false);
  const [editingLesson, setEditingLesson] = useState<string | null>(null);
  const [activeSectionId, setActiveSectionId] = useState("");
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonDescription, setLessonDescription] = useState("");
  const [lessonContentType, setLessonContentType] = useState<LessonContentKind>("video");
  const [videoProvider, setVideoProvider] = useState("youtube");
  const [videoUrl, setVideoUrl] = useState("");
  const [duration, setDuration] = useState("0");
  const [isPreview, setIsPreview] = useState(false);
  const [lessonStatus, setLessonStatus] = useState<PublicationStatus>("draft");
  const [selectedLessonPdf, setSelectedLessonPdf] = useState<File | null>(null);
  const [existingLessonPdfName, setExistingLessonPdfName] = useState("");

  const [activeLessonId, setActiveLessonId] = useState("");
  const [contentEditor, setContentEditor] = useState(false);
  const [editingContent, setEditingContent] = useState<string | null>(null);
  const [contentTitle, setContentTitle] = useState("");
  const [contentType, setContentType] = useState<ContentType>("text");
  const [contentBody, setContentBody] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [contentStatus, setContentStatus] = useState<PublicationStatus>("draft");

  const selectedCourse = courses.find((course) => course.id === courseId) ?? null;
  const activeContents = sortByPosition(contents.filter((item) => item.lesson_id === activeLessonId));

  const makePayload = useCallback((
    section: Section,
    lessonRows: Lesson[] = lessons,
    contentRows: MiniContent[] = contents,
  ): ChapterPayload => ({
    section,
    lessons: sortByPosition(lessonRows.filter((lesson) => lesson.section_id === section.id)).map((lesson) => ({
      ...lesson,
      contents: sortByPosition(contentRows.filter((item) => item.lesson_id === lesson.id)),
    })),
  }), [contents, lessons]);

  const loadData = useCallback(async (options?: { preserveView?: boolean; silent?: boolean }) => {
    const requestId = ++loadRequest.current;
    const preserveView = options?.preserveView ?? false;
    const silent = options?.silent ?? false;
    if (!courseId) {
      revisionRef.current = ""; setWorkspaceRevision(""); activeEnrollmentsRef.current = 0;
      setSections([]); setLessons([]); setContents([]); setLegacyDrafts([]);
      setLoading(false); setRefreshing(false);
      return;
    }
    if (!preserveView) { revisionRef.current = ""; setWorkspaceRevision(""); setLoading(true); }
    else if (!silent) setRefreshing(true);
    if (!silent) setError("");
    try {
      const payload = await readMaterialWorkspace<Section, Lesson, MiniContent, LegacyChapterDraft>(supabase, courseId);
      if (requestId !== loadRequest.current) return;
      if (payload.revision !== revisionRef.current) {
        revisionRef.current = payload.revision;
        setWorkspaceRevision(payload.revision);
        setSections(sortByPosition(payload.sections));
        setLessons(sortByPosition(payload.lessons));
        setContents(sortByPosition(payload.contents));
      }
      activeEnrollmentsRef.current = Number(payload.active_enrollments ?? 0);
      setLegacyDrafts(payload.legacy_drafts ?? []);
      void sweepUnusedMaterialFiles(supabase, courseId);
    } catch (err) {
      if (requestId !== loadRequest.current) return;
      if (!silent || isMaterialAccessError(err)) setError(errorMessage(err));
      if (!preserveView || isMaterialAccessError(err)) {
        revisionRef.current = ""; setWorkspaceRevision("");
        setSections([]); setLessons([]); setContents([]); setLegacyDrafts([]);
        if (isMaterialAccessError(err)) setPreviewPayload(null);
      }
    } finally {
      if (requestId === loadRequest.current) {
        setLoading(false); setRefreshing(false); setClientNow(Date.now());
      }
    }
  }, [courseId, supabase]);

  useEffect(() => {
    void loadData();
    return () => { loadRequest.current += 1; };
  }, [loadData]);

  useMaterialAutoSync(courseId,
    loading || saving || refreshing || sectionEditor || lessonEditor || contentEditor || Boolean(previewPayload),
    () => loadData({ preserveView: true, silent: true }));

  useEffect(() => {
    if (!openSectionMenuId) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !sectionActionsRef.current?.contains(event.target)) {
        setOpenSectionMenuId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenSectionMenuId(null);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openSectionMenuId]);

  async function writeMaterial(action: MaterialAction, data: object, expected: object | null, revision: string) {
    try {
      await writeMaterialWorkspace(supabase, courseId, action, data, expected, revision);
    } catch (err) {
      if (isMaterialConflict(err)) await loadData({ preserveView: true, silent: true });
      throw err;
    }
  }

  async function openParticipantPreview(section: Section) {
    const payload = makePayload(section);
    setPreviewPayload(payload);
    setPreviewLessonId(payload.lessons[0]?.id ?? "");
    setPreviewUrls({});
    const paths = Array.from(new Set(payload.lessons.flatMap((lesson) => [
      lesson.resource_path,
      ...lesson.contents.map((content) => content.resource_path),
    ].filter((path): path is string => Boolean(path) && !/^https?:\/\//i.test(path!)))));
    if (paths.length === 0) {
      setPreviewLoading(false);
      return;
    }
    setPreviewLoading(true);
    try {
      const signed = await Promise.all(paths.map(async (path) => {
        const { data, error: signedError } = await supabase.storage
          .from("learning-resources")
          .createSignedUrl(path, 60 * 60);
        return signedError || !data?.signedUrl ? null : [path, data.signedUrl] as const;
      }));
      setPreviewUrls(Object.fromEntries(signed.filter((item): item is readonly [string, string] => Boolean(item))));
    } finally {
      setPreviewLoading(false);
    }
  }

  function openSection(section?: Section) {
    sectionEditRef.current = { revision: workspaceRevision, row: section ?? null };
    setEditingSection(section?.id ?? null);
    setSectionTitle(section?.title ?? "");
    setSectionDescription(section?.description ?? "");
    setError("");
    setSectionEditor(true);
  }

  async function saveSection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sectionTitle.trim() || !courseId) return;
    const snapshot = sectionEditRef.current;
    const oldSection = snapshot.row;
    if (editingSection && !oldSection) return;

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const section: Section = {
        id: editingSection ?? createEntityId(),
        course_id: courseId,
        title: sectionTitle.trim(),
        description: sectionDescription.trim() || null,
        position: oldSection?.position ?? Math.max(-1, ...sections.map((item) => item.position)) + 1,
        created_at: oldSection?.created_at ?? new Date().toISOString(),
      };
      await writeMaterial("save_section", section, oldSection, snapshot.revision);
      setSectionEditor(false);
      setNotice("Bab berhasil disimpan dan tersedia di Manajemen Materi.");
      await loadData({ preserveView: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function deleteSection(section: Section) {
    const revision = workspaceRevision;
    const confirmed = await confirmDialog({
      title: "Hapus Bab?",
      message: `Hapus Bab "${section.title}" beserta materi di dalamnya dari kurikulum resmi? Perubahan berlaku langsung.
Bab yang terhubung dengan tugas atau progres peserta dilindungi.`,
      confirmLabel: "Ya, hapus Bab",
      variant: "danger",
    });
    if (!confirmed) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await writeMaterial("delete_section", { id: section.id }, section, revision);
      setNotice("Bab berhasil dihapus.");
      await loadData({ preserveView: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function openLesson(sectionId: string, lesson?: Lesson) {
    lessonEditRef.current = { revision: workspaceRevision, row: lesson ?? null };
    const kind = getLessonContentKind(lesson?.video_provider);
    setActiveSectionId(sectionId);
    setEditingLesson(lesson?.id ?? null);
    setLessonTitle(lesson?.title ?? "");
    setLessonDescription(lesson?.content ?? "");
    setLessonContentType(kind);
    setVideoProvider(kind === "video" ? (lesson?.video_provider ?? "youtube") : "youtube");
    setVideoUrl(lesson?.video_url ?? "");
    setDuration(String(lesson?.duration_minutes ?? 0));
    setIsPreview(Boolean(lesson?.is_preview));
    setLessonStatus(lesson?.status === "published" ? "published" : "draft");
    setSelectedLessonPdf(null);
    setExistingLessonPdfName(kind === "pdf" ? (lesson?.resource_path?.split("/").filter(Boolean).pop() ?? "File PDF tersimpan") : "");
    setError("");
    setLessonEditor(true);
  }

  async function saveLesson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = lessonTitle.trim();
    const body = lessonDescription.trim();
    const url = videoUrl.trim();
    const kind = lessonContentType;
    if (!title || !activeSectionId) return;
    const section = sections.find((item) => item.id === activeSectionId);
    if (!section) return;
    if (["text", "info"].includes(kind) && !body) {
      setError(kind === "info" ? "Isi informasi wajib diisi." : "Isi materi teks wajib diisi.");
      return;
    }
    if (["video", "link"].includes(kind) && !url) {
      setError(kind === "link" ? "URL tujuan wajib diisi." : "URL video wajib diisi.");
      return;
    }
    const minutes = Number(duration);
    if (kind === "video" && (!Number.isSafeInteger(minutes) || minutes < 0)) {
      setError("Durasi materi harus berupa angka bulat 0 atau lebih.");
      return;
    }
    const snapshot = lessonEditRef.current;
    const old = snapshot.row;
    const oldKind = getLessonContentKind(old?.video_provider);
    if (kind === "pdf" && !selectedLessonPdf && !(oldKind === "pdf" && old?.resource_path)) {
      setError("Pilih dokumen PDF terlebih dahulu.");
      return;
    }
    if (selectedLessonPdf) {
      const extension = selectedLessonPdf.name.split(".").pop()?.toLowerCase();
      if (extension !== "pdf" || (selectedLessonPdf.type && !["application/pdf", "application/octet-stream"].includes(selectedLessonPdf.type))) {
        setError("File harus berformat PDF.");
        return;
      }
      if (selectedLessonPdf.size > 20 * 1024 * 1024) {
        setError("Ukuran PDF maksimal 20 MB.");
        return;
      }
    }

    const requiresConfirmation = lessonStatus === "published" && old?.status !== "published" && activeEnrollmentsRef.current > 0;
    if (requiresConfirmation && !(await confirmDialog({
      title: "Publikasikan Materi Inti?",
      message: "Materi inti baru menambah persyaratan belajar peserta aktif. Sistem melindungi peserta yang sudah menyelesaikan materi dan belum menerima sertifikat. Lanjutkan publikasi?",
      confirmLabel: "Publikasikan",
      variant: "primary",
    }))) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const lessonId = editingLesson ?? createEntityId();
      const sectionLessons = lessons.filter((item) => item.section_id === activeSectionId);
      let resourcePath: string | null = null;
      if (kind === "pdf") {
        resourcePath = oldKind === "pdf" ? (old?.resource_path ?? null) : null;
        if (selectedLessonPdf) {
          const safeName = sanitizeLessonFileName(selectedLessonPdf.name);
          const path = `courses/${courseId}/lessons/${lessonId}/${createEntityId()}-${safeName}`;
          const { error: uploadError } = await supabase.storage
            .from("learning-resources")
            .upload(path, selectedLessonPdf, {
              cacheControl: "3600",
              contentType: "application/pdf",
              upsert: false,
            });
          if (uploadError) throw new Error(`Gagal mengunggah PDF: ${uploadError.message}`);
          resourcePath = path;
        }
      } else if (kind === "video" && oldKind === "video") {
        // File media lama pada Materi Inti tetap dipertahankan agar materi terdahulu tidak rusak.
        resourcePath = old?.resource_path ?? null;
      }

      const lesson: Lesson = {
        id: lessonId,
        section_id: activeSectionId,
        title,
        content: body || null,
        video_provider: kind === "video" ? videoProvider : kind,
        video_url: ["video", "link"].includes(kind) ? url || null : null,
        resource_path: resourcePath,
        duration_minutes: kind === "video" ? minutes : 0,
        is_preview: isPreview,
        status: lessonStatus,
        position: old?.position ?? Math.max(-1, ...sectionLessons.map((item) => item.position)) + 1,
        created_at: old?.created_at ?? new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      await writeMaterial("save_lesson", { ...lesson, confirm_curriculum_change: requiresConfirmation }, old, snapshot.revision);
      setLessonEditor(false);
      setSelectedLessonPdf(null);
      setExistingLessonPdfName("");
      setNotice("Materi Inti berhasil disimpan.");
      await loadData({ preserveView: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function deleteLesson(lesson: Lesson) {
    const revision = workspaceRevision;
    const section = sections.find((item) => item.id === lesson.section_id);
    if (!section) return;

    const confirmed = await confirmDialog({
      title: "Hapus Materi Inti?",
      message: `Hapus Materi Inti \"${lesson.title}\" dari kurikulum resmi? Perubahan berlaku langsung.`,
      confirmLabel: "Ya, hapus materi",
      variant: "danger",
    });
    if (!confirmed) return;

    setSaving(true);
    setError("");
    setNotice("");
    try {
      await writeMaterial("delete_lesson", { id: lesson.id }, lesson, revision);
      if (activeLessonId === lesson.id) setActiveLessonId("");
      setNotice("Materi Inti berhasil dihapus.");
      await loadData({ preserveView: true });
    } catch (err) {

      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function openContent(lessonId: string, item?: MiniContent) {
    contentEditRef.current = { revision: workspaceRevision, row: item ?? null };
    setActiveLessonId(lessonId);
    setEditingContent(item?.id ?? null);
    setContentTitle(item?.title ?? "");
    setContentType(item?.content_type ?? "text");
    setContentStatus(item?.status === "published" ? "published" : "draft");
    setContentBody(item?.body ?? "");
    setMediaUrl(item?.media_url ?? "");
    setLinkUrl(item?.link_url ?? "");
    setLinkLabel(item?.link_label ?? "");
    setSelectedFile(null);
    setError("");
    setContentEditor(true);
  }

  async function saveContent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeLessonId || !contentTitle.trim()) return;
    const lesson = lessons.find((item) => item.id === activeLessonId);
    const section = lesson ? sections.find((item) => item.id === lesson.section_id) : null;
    if (!lesson || !section) return;
    if (["text", "callout"].includes(contentType) && !contentBody.trim()) {
      setError("Isi mini materi wajib diisi.");
      return;
    }
    if (["tiktok", "youtube"].includes(contentType) && !mediaUrl.trim()) {
      setError("URL video wajib diisi.");
      return;
    }
    if (contentType === "link" && !linkUrl.trim()) {
      setError("URL tautan wajib diisi.");
      return;
    }
    if (["image", "pdf", "audio"].includes(contentType) && !selectedFile && !mediaUrl.trim() && !contentEditRef.current.row?.resource_path) {
      setError("Pilih file atau masukkan URL file.");
      return;
    }
    if (selectedFile && selectedFile.size > 20 * 1024 * 1024) {
      setError("Ukuran file maksimal 20 MB.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const snapshot = contentEditRef.current;
      const old = snapshot.row;
      let resourcePath = ["image", "pdf", "audio"].includes(contentType) && !mediaUrl.trim()
        ? old?.resource_path ?? null
        : null;
      if (selectedFile) {
        const allowed: Record<string, string[]> = {
          image: ["jpg", "jpeg", "png", "webp"],
          pdf: ["pdf"],
          audio: ["mp3", "wav", "ogg"],
        };
        const extension = selectedFile.name.split(".").pop()?.toLowerCase() ?? "";
        if (!allowed[contentType]?.includes(extension)) throw new Error("Format file tidak sesuai dengan jenis mini materi.");
        const safeName = selectedFile.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").toLowerCase();
        const fileId = createEntityId();
        const path = `courses/${courseId}/lessons/${activeLessonId}/${fileId}-${safeName}`;
        const { error: uploadError } = await supabase.storage.from("learning-resources").upload(path, selectedFile, {
          cacheControl: "3600",
          contentType: selectedFile.type || "application/octet-stream",
          upsert: false,
        });
        if (uploadError) throw uploadError;
        resourcePath = path;
      }

      const position = old?.position ?? Math.max(-1, ...activeContents.map((item) => item.position)) + 1;
      const item: MiniContent = {
        id: editingContent ?? createEntityId(),
        lesson_id: activeLessonId,
        title: contentTitle.trim(),
        content_type: contentType,
        body: contentBody.trim() || null,
        media_url: selectedFile ? null : mediaUrl.trim() || null,
        resource_path: resourcePath,
        link_url: linkUrl.trim() || null,
        link_label: linkLabel.trim() || null,
        settings: {
          ...Object.fromEntries(Object.entries(old?.settings ?? {}).filter(([key]) =>
            resourcePath && !selectedFile || !["file_name", "file_size", "mime_type"].includes(key)
          )),
          ...(selectedFile ? {
            file_name: selectedFile.name,
            file_size: selectedFile.size,
            mime_type: selectedFile.type || null,
          } : {}),
        },
        position,
        status: contentStatus,
        created_at: old?.created_at ?? new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      await writeMaterial("save_content", item, old, snapshot.revision);
      setContentEditor(false);
      setSelectedFile(null);
      setNotice("Mini Materi berhasil disimpan.");
      await loadData({ preserveView: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function deleteContent(item: MiniContent) {
    const revision = workspaceRevision;
    const lesson = lessons.find((row) => row.id === item.lesson_id);
    const section = lesson ? sections.find((row) => row.id === lesson.section_id) : null;
    if (!section) return;
    const confirmed = await confirmDialog({
      title: "Hapus Mini Materi?",
      message: `Hapus Mini Materi \"${item.title}\" dari kurikulum resmi?`,
      confirmLabel: "Ya, hapus Mini Materi",
      variant: "danger",
    });
    if (!confirmed) return;
    setSaving(true);
    setError("");
    try {
      await writeMaterial("delete_content", { id: item.id }, item, revision);
      setNotice("Mini Materi berhasil dihapus.");
      await loadData({ preserveView: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function moveSection(section: Section, direction: -1 | 1) {
    const ordered = sortByPosition(sections);
    const other = ordered[ordered.findIndex((item) => item.id === section.id) + direction];
    if (!other) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await writeMaterial("move_section", { id: section.id, target_id: other.id, position: section.position, target_position: other.position }, null, workspaceRevision);
      setNotice("Urutan Bab berhasil diperbarui.");
      await loadData({ preserveView: true });
    } catch (err) {
      const message = errorMessage(err);
      await loadData({ preserveView: true });
      setError(message);
    } finally {
      setSaving(false);
    }
  }

  async function moveLesson(lesson: Lesson, direction: -1 | 1) {
    const ordered = sortByPosition(lessons.filter((item) => item.section_id === lesson.section_id));
    const other = ordered[ordered.findIndex((item) => item.id === lesson.id) + direction];
    if (!other) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await writeMaterial("move_lesson", { id: lesson.id, target_id: other.id, position: lesson.position, target_position: other.position }, null, workspaceRevision);
      setNotice("Urutan Materi Inti berhasil diperbarui.");
      await loadData({ preserveView: true });
    } catch (err) {
      const message = errorMessage(err);
      await loadData({ preserveView: true });
      setError(message);
    } finally {
      setSaving(false);
    }
  }

  async function restoreLegacyDraft(draft: LegacyChapterDraft) {
    const revision = workspaceRevision;
    const confirmed = await confirmDialog({
      title: "Pulihkan draft lama?",
      message: `Buat salinan Bab "${draft.title}" sebagai Bab baru. Semua materi salinan berstatus Draft dan tidak menggantikan materi resmi yang sudah ada.`,
      confirmLabel: "Pulihkan sebagai draft",
      variant: "primary",
    });
    if (!confirmed) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await writeMaterial("restore_legacy", { id: draft.id }, null, revision);
      setNotice("Draft lama dipulihkan sebagai Bab baru. Periksa dan publikasikan materi jika sudah siap.");
      await loadData({ preserveView: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const stats = {
    sections: sections.length,
    lessons: lessons.length,
    mini: contents.length,
    published: lessons.filter((item) => item.status === "published").length,
  };

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#4C1D95] via-[#6D28D9] to-[#8B5CF6] p-5 text-white shadow-[0_14px_34px_rgba(76,29,149,0.12)] sm:p-7">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <p className="text-[9px] font-extrabold uppercase tracking-[0.2em] text-violet-100">Curriculum studio</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Kelola Bab & Materi</h2>
            <p className="mt-2 max-w-2xl text-xs leading-6 text-violet-50/90">
              Buat dan edit Bab, Materi Inti, serta Mini Materi di kelas yang ditugaskan. Pilih Draft atau Dipublikasikan sesuai kesiapan materi.
            </p>
          </div>
        </div>
      </section>

      {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"><AlertCircle size={15} className="mt-0.5 shrink-0" />{error}</div>}
      {notice && <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700"><CheckCircle2 size={15} className="mt-0.5 shrink-0" />{notice}</div>}

      {legacyDrafts.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-slate-900">Draft dari sistem lama</h3>
          <p className="mt-1 text-xs text-slate-500">Pulihkan sebagai salinan Bab baru tanpa mengubah atau menerbitkan materi resmi yang sudah ada.</p>
          <div className="mt-3 space-y-2">
            {legacyDrafts.map((draft) => (
              <div key={draft.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
                <span className="text-xs font-medium text-slate-800">{draft.title}</span>
                <button type="button" disabled={saving || loading || refreshing} onClick={() => void restoreLegacyDraft(draft)} className="rounded-lg border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-violet-700 disabled:opacity-50">Pulihkan draft</button>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-[#EEEAF7] bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 flex-1">
            <label htmlFor="mentor-course" className={labelClass}>Pilih kelas yang ditugaskan</label>
            <select id="mentor-course" value={courseId} disabled={saving || loading || refreshing}
              onChange={(event) => {
                ++loadRequest.current;
                revisionRef.current = ""; setWorkspaceRevision(""); activeEnrollmentsRef.current = 0;
                setLoading(true);
                setSections([]);
                setLessons([]);
                setContents([]);
                setLegacyDrafts([]);
                setNotice("");
                setError("");
                setActiveLessonId("");
                setActiveSectionId("");
                setSectionEditor(false);
                setLessonEditor(false);
                setContentEditor(false);
                setPreviewPayload(null);
                setOpenSectionMenuId(null);
                setCourseId(event.target.value);
              }} className={inputClass}>
              {courses.length === 0 && <option value="">Belum ada kelas ditugaskan</option>}
              {courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void loadData({ preserveView: true })} disabled={loading || refreshing || saving} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-3.5 text-[10px] font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={14} className={loading || refreshing ? "animate-spin" : ""} /> Perbarui</button>
            <button type="button" onClick={() => openSection()} disabled={!courseId || saving || loading || refreshing} className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-700 px-4 text-[10px] font-bold text-white hover:bg-violet-800 disabled:opacity-50"><Plus size={14} /> Tambah Bab</button>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["Total Bab", stats.sections],
            ["Materi Inti", stats.lessons],
            ["Mini Materi", stats.mini],
            ["Materi Terbit", stats.published],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-slate-50 p-3">
              <p className="text-[9px] font-semibold text-slate-500">{label}</p>
              <p className="mt-1 text-xl font-extrabold text-slate-900">{value}</p>
            </div>
          ))}
        </div>
      </section>

      {!courseId ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <BookOpen className="mx-auto text-slate-300" size={32} />
          <h3 className="mt-3 text-sm font-bold text-slate-800">Belum ada kelas yang ditugaskan</h3>
          <p className="mt-1 text-xs text-slate-500">Minta Admin menetapkan kelas melalui Manajemen Mentor.</p>
        </div>
      ) : loading ? (
        <div className="rounded-2xl border border-[#EEEAF7] bg-white p-10 text-center text-xs text-slate-500"><RefreshCw className="mx-auto mb-2 animate-spin text-violet-700" size={20} />Memuat struktur kurikulum...</div>
      ) : (
        <div className="space-y-4">
          {sections.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Layers3 className="mx-auto text-slate-300" size={32} />
              <h3 className="mt-3 text-sm font-bold text-slate-800">Kurikulum belum memiliki Bab</h3>
              <p className="mt-1 text-xs text-slate-500">Mulai dengan membuat Bab pertama untuk kelas {selectedCourse?.title ?? ""}.</p>
              <button type="button" onClick={() => openSection()} className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-violet-700 px-4 text-[10px] font-bold text-white"><Plus size={14} /> Buat Bab pertama</button>
            </div>
          )}

          {sortByPosition(sections).map((section, sectionIndex) => {
            const sectionLessons = sortByPosition(lessons.filter((lesson) => lesson.section_id === section.id));
            return (
              <section key={section.id} className="rounded-2xl border border-[#EEEAF7] bg-white shadow-sm">
                <div className="rounded-t-2xl border-b border-slate-100 bg-white p-4 sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                        <Layers3 size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-violet-700">Bab {sectionIndex + 1}</p>
                        </div>
                        <h3 className="mt-1 text-base font-semibold leading-snug text-slate-900">{section.title}</h3>
                        {section.description && <p className="mt-1.5 max-w-[78ch] text-xs leading-6 text-slate-500">{section.description}</p>}
                        <p className="mt-1.5 text-[9px] font-medium text-slate-400">{sectionLessons.length} Materi Inti · {contents.filter((item) => sectionLessons.some((lesson) => lesson.id === item.lesson_id)).length} Mini Materi</p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center justify-end gap-1.5">
                      <button
                        type="button"
                        title="Pindah Bab ke atas"
                        aria-label="Pindah Bab ke atas"
                        onClick={() => void moveSection(section, -1)}
                        disabled={sectionIndex === 0 || saving || refreshing}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        type="button"
                        title="Pindah Bab ke bawah"
                        aria-label="Pindah Bab ke bawah"
                        onClick={() => void moveSection(section, 1)}
                        disabled={sectionIndex === sections.length - 1 || saving || refreshing}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <ArrowDown size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openLesson(section.id)}
                        disabled={saving || refreshing}
                        aria-label="Tambah Materi Inti"
                        title="Tambah Materi Inti"
                        className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#260047] text-white transition hover:bg-[#09483F] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus size={17} />
                      </button>
                      <div ref={openSectionMenuId === section.id ? sectionActionsRef : null} className="relative">
                        <button
                          type="button"
                          onClick={() => setOpenSectionMenuId((current) => current === section.id ? null : section.id)}
                          aria-label={`Aksi lainnya untuk Bab ${sectionIndex + 1}`}
                          aria-haspopup="menu"
                          aria-expanded={openSectionMenuId === section.id}
                          aria-controls={openSectionMenuId === section.id ? `section-actions-${section.id}` : undefined}
                          title="Aksi Bab"
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#260047]"
                        >
                          <MoreHorizontal size={18} />
                        </button>
                        {openSectionMenuId === section.id && (
                          <div
                            id={`section-actions-${section.id}`}
                            role="menu"
                            aria-label={`Aksi Bab ${section.title}`}
                            className="absolute right-0 top-full z-40 mt-2 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_12px_30px_rgba(25,15,40,.16)]"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenSectionMenuId(null);
                                void openParticipantPreview(section);
                              }}
                              disabled={previewLoading || saving || refreshing}
                              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Eye size={15} className="text-slate-500" />
                              Lihat
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenSectionMenuId(null);
                                openSection(section);
                              }}
                              disabled={saving || refreshing}
                              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Pencil size={15} className="text-slate-500" />
                              Edit
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenSectionMenuId(null);
                                void deleteSection(section);
                              }}
                              disabled={saving || refreshing}
                              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-medium text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Trash2 size={15} />
                              Hapus
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {sectionLessons.length === 0 ? (
                    <div className="p-5 text-center text-[10px] text-slate-400">Belum ada Materi Inti pada Bab ini. Tambahkan materi untuk memulai.</div>
                  ) : sectionLessons.map((lesson, lessonIndex) => {
                    const lessonContents = sortByPosition(contents.filter((item) => item.lesson_id === lesson.id));
                    return (
                      <div key={lesson.id} className="p-4 sm:p-5">
                        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                          <div className="flex min-w-0 items-start gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">{getLessonContentKind(lesson.video_provider) === "video" ? <Video size={16} /> : getLessonContentKind(lesson.video_provider) === "link" ? <Link2 size={16} /> : getLessonContentKind(lesson.video_provider) === "pdf" ? <FileText size={16} /> : getLessonContentKind(lesson.video_provider) === "info" ? <AlertCircle size={16} /> : <BookOpen size={16} />}</div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[9px] font-bold text-slate-400">Materi {lessonIndex + 1}</span>
                                <span className={`rounded-full px-2 py-0.5 text-[8px] font-bold ${lesson.status === "published" ? "bg-emerald-50 text-emerald-700" : "bg-violet-50 text-violet-700"}`}>{lesson.status === "published" ? "Dipublikasikan" : "Draft"}</span>
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[8px] font-bold text-slate-600">{lessonContentKindLabel(getLessonContentKind(lesson.video_provider))}</span>
                              </div>
                              <h4 className="mt-1 flex flex-wrap items-center gap-2 text-xs font-extrabold text-slate-900">
                                <span>{lesson.title}</span>
                                {isNewMaterial(lesson.created_at, clientNow) && (
                                  <span className="inline-flex items-center rounded-full bg-[#E8F3F1] px-2 py-0.5 text-[9px] font-bold text-[#09483F]">
                                    Baru
                                  </span>
                                )}
                              </h4>
                              {lesson.content && <p className="mt-1 line-clamp-2 text-[10px] leading-5 text-slate-500">{lesson.content}</p>}
                              <p className="mt-1 text-[9px] text-slate-400">{getLessonContentKind(lesson.video_provider) === "video" ? (lesson.duration_minutes ? `${lesson.duration_minutes} menit` : "Durasi fleksibel") : lessonContentKindLabel(getLessonContentKind(lesson.video_provider))} · {lessonContents.length} Mini Materi</p>
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => void moveLesson(lesson, -1)}
                              disabled={lessonIndex === 0 || saving || refreshing}
                              aria-label={`Pindah materi ${lesson.title} ke atas`}
                              title="Pindah Materi ke atas"
                              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <ArrowUp size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => void moveLesson(lesson, 1)}
                              disabled={lessonIndex === sectionLessons.length - 1 || saving || refreshing}
                              aria-label={`Pindah materi ${lesson.title} ke bawah`}
                              title="Pindah Materi ke bawah"
                              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <ArrowDown size={15} />
                            </button>
                            <button type="button" onClick={() => openLesson(section.id, lesson)} disabled={saving || refreshing} aria-label={`Edit materi ${lesson.title}`} title="Edit Materi Inti" className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"><Pencil size={15} /></button>
                            <button type="button" onClick={() => setActiveLessonId(activeLessonId === lesson.id ? "" : lesson.id)} aria-label={`Kelola Mini Materi untuk ${lesson.title}`} title={`Kelola Mini Materi (${lessonContents.length})`} aria-expanded={activeLessonId === lesson.id} className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${activeLessonId === lesson.id ? "border-violet-200 bg-violet-100 text-violet-800" : "border-violet-100 bg-violet-50 text-violet-800 hover:bg-violet-100"}`}><ListPlus size={16} /></button>
                            <button type="button" onClick={() => void deleteLesson(lesson)} disabled={saving || refreshing} aria-label={`Hapus materi ${lesson.title}`} title="Hapus Materi Inti" className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-100 bg-white text-rose-600 transition hover:bg-rose-50 disabled:opacity-40"><Trash2 size={15} /></button>
                          </div>
                        </div>

                        {activeLessonId === lesson.id && (
                          <div className="mt-4 rounded-2xl border border-violet-100 bg-[#FBFAFF] p-3 sm:p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-violet-700">Mini Materi</p>
                                <p className="mt-1 text-[10px] text-slate-500">Konten pendukung untuk {lesson.title}.</p>
                              </div>
                              <button type="button" onClick={() => openContent(lesson.id)} disabled={saving || refreshing} aria-label="Tambah Mini Materi" title="Tambah Mini Materi" className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-700 text-white transition hover:bg-violet-800 disabled:opacity-40"><Plus size={16} /></button>
                            </div>
                            <div className="mt-3 space-y-2">
                              {lessonContents.length === 0 ? <p className="rounded-xl border border-dashed border-violet-200 p-4 text-center text-[10px] text-slate-400">Belum ada Mini Materi.</p> : lessonContents.map((item) => (
                                <div key={item.id} className="flex flex-col justify-between gap-2 rounded-xl border border-slate-100 bg-white p-3 sm:flex-row sm:items-center">
                                  <div className="flex min-w-0 items-center gap-2.5">
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-violet-700">{contentIcon(item.content_type)}</span>
                                    <div className="min-w-0">
                                      <p className="truncate text-[10px] font-bold text-slate-800">{item.title}</p>
                                      <p className="mt-0.5 text-[9px] text-slate-400">{contentTypes.find((type) => type.value === item.content_type)?.label ?? item.content_type} · {item.status === "published" ? "Dipublikasikan" : "Draft"}</p>
                                    </div>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    <button type="button" onClick={() => openContent(lesson.id, item)} disabled={saving || refreshing} aria-label={`Edit mini materi ${item.title}`} title="Edit Mini Materi" className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"><Pencil size={14} /></button>
                                    <button type="button" onClick={() => void deleteContent(item)} disabled={saving || refreshing} aria-label={`Hapus mini materi ${item.title}`} title="Hapus Mini Materi" className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-100 text-rose-600 transition hover:bg-rose-50 disabled:opacity-40"><Trash2 size={14} /></button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

              </section>
            );
          })}
        </div>
      )}

      {previewPayload && (() => {
        const activeLesson = previewPayload.lessons.find((lesson) => lesson.id === previewLessonId) ?? previewPayload.lessons[0] ?? null;
        return (
          <div className="fixed inset-0 z-[95] flex items-center justify-center overflow-y-auto bg-slate-950/55 p-2 backdrop-blur-sm sm:p-5">
            <section className="my-2 flex max-h-[96vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-[#F7F6FC] shadow-2xl sm:my-5 sm:max-h-[92vh]">
              <header className="flex items-start justify-between gap-3 bg-[#260047] px-4 py-4 text-white sm:px-6">
                <div className="min-w-0"><p className="text-[9px] font-extrabold uppercase tracking-[.18em] text-white/60">Student preview · Read only</p><h3 className="mt-1 truncate text-base font-extrabold sm:text-lg">{previewPayload.section.title}</h3><p className="mt-1 text-[10px] text-white/70">Tampilan simulasi ruang belajar peserta. Progres dan status selesai tidak akan disimpan.</p></div>
                <button type="button" onClick={() => setPreviewPayload(null)} aria-label="Tutup pratinjau" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20"><X size={16} /></button>
              </header>
              <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[280px_minmax(0,1fr)]">
                <aside className="border-b border-slate-200 bg-white p-4 lg:border-b-0 lg:border-r">
                  <p className="text-[9px] font-extrabold uppercase tracking-[.16em] text-[#09483F]">Daftar Materi</p>
                  <div className="mt-3 space-y-2">
                    {previewPayload.lessons.map((lesson, index) => (
                      <button key={lesson.id} type="button" onClick={() => setPreviewLessonId(lesson.id)} className={`w-full rounded-xl border p-3 text-left transition ${activeLesson?.id === lesson.id ? "border-[#260047] bg-[#F7F3FA]" : "border-slate-100 bg-white hover:bg-slate-50"}`}>
                        <span className="text-[9px] font-bold text-slate-400">Materi {index + 1} · {lessonContentKindLabel(getLessonContentKind(lesson.video_provider))}</span><span className="mt-1 block text-[11px] font-bold text-slate-800">{lesson.title}</span><span className="mt-1 block text-[9px] text-slate-400">{lesson.contents.length} Mini Materi</span>
                      </button>
                    ))}
                    {previewPayload.lessons.length === 0 && <p className="rounded-xl bg-slate-50 p-3 text-[10px] text-slate-400">Belum ada Materi Inti pada Bab ini.</p>}
                  </div>
                </aside>
                <main className="min-w-0 p-4 sm:p-6">
                  {previewLoading && <div className="mb-3 rounded-xl bg-amber-50 p-3 text-[10px] text-amber-800">Menyiapkan tautan file untuk pratinjau...</div>}
                  {!activeLesson ? <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-xs text-slate-400">Pilih materi untuk melihat tampilannya.</div> : (
                    <article className="mx-auto max-w-3xl space-y-4">
                      {(() => {
                        const kind = getLessonContentKind(activeLesson.video_provider);
                        const lessonFileUrl = activeLesson.resource_path
                          ? (previewUrls[activeLesson.resource_path] ?? (/^https?:\/\//i.test(activeLesson.resource_path) ? activeLesson.resource_path : null))
                          : null;
                        const videoUrl = activeLesson.video_url || activeLesson.resource_path;
                        const videoEmbed = kind === "video" ? getPreviewEmbedUrl(videoUrl, activeLesson.video_provider ?? "youtube") : null;
                        return (
                          <>
                            <div className="rounded-[20px] bg-white p-4 shadow-sm sm:p-6">
                              <p className="text-[9px] font-extrabold uppercase tracking-[.16em] text-[#09483F]">{previewPayload.section.title} · {lessonContentKindLabel(kind)}</p>
                              <h4 className="mt-2 text-xl font-extrabold leading-tight text-slate-900">{activeLesson.title}</h4>
                              {activeLesson.content && kind !== "text" && kind !== "info" && <p className="mt-3 whitespace-pre-wrap text-xs leading-7 text-slate-600">{activeLesson.content}</p>}
                              {kind === "video" && activeLesson.duration_minutes ? <p className="mt-3 text-[9px] text-slate-400">Durasi {activeLesson.duration_minutes} menit</p> : null}
                            </div>
                            {kind === "video" && videoUrl && (
                              <div className="overflow-hidden rounded-[20px] bg-black shadow-sm">
                                {videoEmbed ? <iframe src={videoEmbed} title={activeLesson.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen className="aspect-video w-full" /> : <a href={videoUrl} target="_blank" rel="noreferrer" className="block p-5 text-center text-xs font-bold text-white">Buka video / media pembelajaran</a>}
                              </div>
                            )}
                            {kind === "text" && <div className="whitespace-pre-wrap rounded-[20px] border border-slate-100 bg-white p-5 text-sm leading-8 text-slate-700 shadow-sm">{activeLesson.content}</div>}
                            {kind === "info" && <div className="rounded-[20px] border border-sky-100 bg-sky-50 p-5 text-sm leading-7 text-sky-950"><p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-sky-800">Informasi Pembelajaran</p><div className="whitespace-pre-wrap">{activeLesson.content}</div></div>}
                            {kind === "link" && activeLesson.video_url && <div className="rounded-[20px] border border-violet-100 bg-white p-6 text-center shadow-sm"><Link2 className="mx-auto text-violet-700" size={26} /><p className="mt-3 text-sm font-bold text-slate-900">Tautan Eksternal</p>{activeLesson.content && <p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-slate-500">{activeLesson.content}</p>}<a href={activeLesson.video_url} target="_blank" rel="noreferrer" className="mt-4 inline-flex rounded-xl bg-[#260047] px-5 py-3 text-xs font-bold text-white">Buka Tautan <ExternalLink size={13} className="ml-2" /></a></div>}
                            {kind === "pdf" && <div className="overflow-hidden rounded-[20px] border border-slate-100 bg-white p-4 shadow-sm">{lessonFileUrl ? <><iframe src={lessonFileUrl} title={activeLesson.title} className="h-[520px] w-full rounded-xl border border-slate-100" /><a href={lessonFileUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex rounded-xl bg-[#260047] px-4 py-2.5 text-xs font-bold text-white">Buka / Unduh PDF <ExternalLink size={13} className="ml-2" /></a></> : <p className="text-xs text-amber-700">File PDF belum dapat dimuat. Periksa file Storage.</p>}</div>}
                          </>
                        );
                      })()}
                      <div className="space-y-3">
                        {activeLesson.contents.map((content, index) => {
                          const fileUrl = content.resource_path ? (previewUrls[content.resource_path] ?? (/^https?:\/\//i.test(content.resource_path) ? content.resource_path : null)) : content.media_url;
                          const youtubeEmbed = content.content_type === "youtube" ? getPreviewEmbedUrl(content.media_url, "youtube") : null;
                          const tiktokEmbed = content.content_type === "tiktok" ? getTikTokPreviewUrl(content.media_url) : null;
                          return (
                            <section key={content.id} className="overflow-hidden rounded-[18px] border border-slate-100 bg-white p-4 shadow-sm sm:p-5">
                              <p className="text-[9px] font-extrabold uppercase tracking-[.14em] text-[#09483F]">Mini Materi {index + 1}</p><h5 className="mt-1 text-sm font-extrabold text-slate-900">{content.title}</h5>
                              {content.content_type === "text" && <p className="mt-3 whitespace-pre-wrap text-xs leading-7 text-slate-600">{content.body}</p>}
                              {content.content_type === "callout" && <div className="mt-3 rounded-xl border-l-4 border-[#09483F] bg-emerald-50 p-4 text-xs leading-6 text-emerald-950">{content.body}</div>}
                              {youtubeEmbed && <iframe src={youtubeEmbed} title={content.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen className="mt-3 aspect-video w-full rounded-xl" />}
                              {tiktokEmbed && <iframe src={tiktokEmbed} title={content.title} allow="encrypted-media; fullscreen; picture-in-picture" className="mx-auto mt-3 aspect-[9/16] w-full max-w-[300px] rounded-xl" />}
                              {content.content_type === "image" && (fileUrl ? <img src={fileUrl} alt={content.title} className="mt-3 max-h-[520px] w-full rounded-xl object-contain" /> : <p className="mt-3 text-[10px] text-amber-700">File gambar belum dapat dimuat untuk pratinjau.</p>)}
                              {content.content_type === "pdf" && (fileUrl ? <iframe src={fileUrl} title={content.title} className="mt-3 h-[480px] w-full rounded-xl border border-slate-100" /> : <p className="mt-3 text-[10px] text-amber-700">File PDF belum dapat dimuat untuk pratinjau.</p>)}
                              {content.content_type === "audio" && (fileUrl ? <audio controls src={fileUrl} className="mt-3 w-full" /> : <p className="mt-3 text-[10px] text-amber-700">File audio belum dapat dimuat untuk pratinjau.</p>)}
                              {content.content_type === "link" && content.link_url && <a href={content.link_url} target="_blank" rel="noreferrer" className="mt-3 inline-flex text-xs font-bold text-[#260047] underline">{content.link_label || "Buka tautan"}</a>}
                              {(content.content_type === "youtube" && !youtubeEmbed || content.content_type === "tiktok" && !tiktokEmbed) && content.media_url && <a href={content.media_url} target="_blank" rel="noreferrer" className="mt-3 inline-flex text-xs font-bold text-[#260047] underline">Buka video di tab baru</a>}
                            </section>
                          );
                        })}
                        {activeLesson.contents.length === 0 && <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-400">Belum ada Mini Materi untuk materi ini.</div>}
                      </div>
                    </article>
                  )}
                </main>
              </div>
            </section>
          </div>
        );
      })()}

      {sectionEditor && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <form onSubmit={saveSection} className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-violet-700">Bab & Materi</p><h3 className="mt-1 text-lg font-extrabold text-slate-900">{editingSection ? "Edit Bab" : "Tambah Bab"}</h3></div>
              <button type="button" onClick={() => { if (!saving) setSectionEditor(false); }} className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 text-slate-500"><X size={15} /></button>
            </div>
            {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
            <label className={`${labelClass} mt-5`}>Nama Bab *<input required maxLength={160} value={sectionTitle} onChange={(event) => setSectionTitle(event.target.value)} className={inputClass} placeholder="Contoh: Dasar-Dasar Desain" /></label>
            <label className={`${labelClass} mt-4`}>Deskripsi Bab<textarea rows={3} maxLength={1000} value={sectionDescription} onChange={(event) => setSectionDescription(event.target.value)} className="mt-1.5 min-h-[112px] w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm font-normal leading-6 outline-none placeholder:text-sm placeholder:font-normal placeholder:text-slate-400 focus:border-violet-500" placeholder="Gambaran singkat isi Bab." /></label>
            <p className="mt-4 rounded-xl bg-violet-50 p-3 text-xs font-normal leading-5 text-violet-800">Bab langsung tersimpan di kurikulum kelas. Materi di dalamnya dapat disimpan sebagai Draft atau Dipublikasikan.</p>
            <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => { if (!saving) setSectionEditor(false); }} className="h-11 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-600">Batal</button><button disabled={saving || refreshing} className="h-11 rounded-xl bg-violet-700 px-5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Menyimpan..." : "Simpan Bab"}</button></div>
          </form>
        </div>
      )}

      {lessonEditor && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3 backdrop-blur-md sm:p-6"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflowY: "auto",
            backgroundColor: "rgba(2, 6, 23, 0.60)",
            backdropFilter: "blur(10px)",
            padding: "12px",
          }}
        >
          <div
            className="my-auto flex w-full max-w-[560px] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
            style={{
              width: "min(560px, calc(100vw - 24px))",
              maxWidth: "560px",
              maxHeight: "calc(100dvh - 24px)",
            }}
          >
            <div className="flex shrink-0 items-center justify-between bg-[#6D28D9] px-5 py-4 text-white sm:px-6">
              <div>
                <h3 className="text-lg font-bold">
                  {editingLesson ? "Edit Materi" : "Tambah Materi Baru"}
                </h3>
                <p className="mt-1 text-xs text-violet-50">
                  Lengkapi informasi materi pembelajaran.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!saving) {
                    setLessonEditor(false);
                    setSelectedLessonPdf(null);
                    setError("");
                  }
                }}
                disabled={saving || refreshing}
                aria-label="Tutup formulir materi"
                className="rounded-xl bg-white/15 p-2 text-white hover:bg-white/25 disabled:opacity-50"
              >
                <X size={19} />
              </button>
            </div>

            <form
              onSubmit={saveLesson}
              className="min-h-0 space-y-5 overflow-y-auto p-4 sm:p-6"
              style={{ maxHeight: "calc(100dvh - 112px)" }}
            >
              {error && (
                <div className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label className="mb-2 block text-sm font-medium leading-5 text-slate-700">
                  Judul Materi *
                </label>
                <input
                  required
                  maxLength={180}
                  value={lessonTitle}
                  onChange={(event) => setLessonTitle(event.target.value)}
                  placeholder="Contoh: Pengenalan Desain Grafis"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-normal text-[#1B1730] outline-none placeholder:text-sm placeholder:font-normal placeholder:text-[#9A929F] focus:border-violet-500 focus:bg-white focus:ring-2 focus:ring-violet-500/10"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium leading-5 text-slate-700">
                  Jenis Materi *
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {([
                    { value: "video", label: "Video Pembelajaran", description: "YouTube, Vimeo, atau video langsung", icon: Video },
                    { value: "text", label: "Materi Teks", description: "Artikel atau penjelasan pembelajaran", icon: BookOpen },
                    { value: "link", label: "Link Eksternal", description: "WhatsApp, website, Google Drive", icon: Link2 },
                    { value: "pdf", label: "Upload PDF", description: "Modul, panduan, atau bahan bacaan", icon: FileText },
                    { value: "info", label: "Informasi", description: "Pengumuman atau catatan kelas", icon: AlertCircle },
                  ] as const).map((item) => {
                    const Icon = item.icon;
                    const active = lessonContentType === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => {
                          setLessonContentType(item.value);
                          setError("");
                        }}
                        className={`flex min-h-[76px] items-start gap-3 rounded-xl border p-3 text-left transition ${
                          active
                            ? "border-violet-400 bg-violet-50 ring-2 ring-violet-100"
                            : "border-slate-200 bg-white hover:border-violet-200 hover:bg-violet-50/40"
                        }`}
                      >
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${active ? "bg-violet-700 text-white" : "bg-slate-100 text-slate-600"}`}>
                          <Icon size={17} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-bold text-slate-800">{item.label}</span>
                          <span className="mt-1 block text-[10px] leading-4 text-slate-500">{item.description}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {lessonContentType === "video" && (
                <div className="rounded-2xl border border-slate-100 p-4">
                  <div className="mb-4 flex items-center gap-2">
                    <Video size={18} className="text-violet-700" />
                    <h4 className="text-sm font-bold text-slate-800">Pengaturan Video</h4>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm font-medium text-slate-700">
                      Penyedia Video
                      <select
                        value={videoProvider}
                        onChange={(event) => setVideoProvider(event.target.value)}
                        className="mt-1.5 h-12 w-full rounded-xl border-0 bg-[#F7F6FC] px-4 text-sm text-[#1B1730] outline-none focus:ring-2 focus:ring-violet-200"
                      >
                        <option value="youtube">YouTube</option>
                        <option value="vimeo">Vimeo</option>
                        <option value="external">Video Eksternal / MP4</option>
                      </select>
                    </label>
                    <label className="block text-sm font-medium text-slate-700">
                      Durasi (Menit)
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={duration}
                        onChange={(event) => setDuration(event.target.value)}
                        className="mt-1.5 h-12 w-full rounded-xl border-0 bg-[#F7F6FC] px-4 text-sm text-[#1B1730] outline-none focus:ring-2 focus:ring-violet-200"
                      />
                    </label>
                  </div>
                  <label className="mt-4 block text-sm font-medium text-slate-700">
                    URL Video *
                    <input
                      required
                      type="url"
                      value={videoUrl}
                      onChange={(event) => setVideoUrl(event.target.value)}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className="mt-1.5 h-12 w-full rounded-xl border-0 bg-[#F7F6FC] px-4 text-sm text-[#1B1730] outline-none focus:ring-2 focus:ring-violet-200"
                    />
                  </label>
                  <label className="mt-4 block text-sm font-medium text-slate-700">
                    Deskripsi video (opsional)
                    <textarea
                      rows={3}
                      value={lessonDescription}
                      onChange={(event) => setLessonDescription(event.target.value)}
                      placeholder="Tambahkan ringkasan singkat video..."
                      className="mt-1.5 min-h-[90px] w-full rounded-xl border-0 bg-[#F7F6FC] px-4 py-3 text-sm leading-6 text-[#1B1730] outline-none focus:ring-2 focus:ring-violet-200"
                    />
                  </label>
                </div>
              )}

              {lessonContentType === "text" && (
                <label className="block text-sm font-medium leading-5 text-slate-700">
                  Isi Materi Teks *
                  <textarea
                    required
                    rows={7}
                    value={lessonDescription}
                    onChange={(event) => setLessonDescription(event.target.value)}
                    placeholder="Tuliskan materi, penjelasan, langkah-langkah, atau panduan pembelajaran..."
                    className="mt-1.5 min-h-[190px] w-full rounded-xl border-0 bg-[#F7F6FC] px-4 py-3 text-sm leading-7 text-[#1B1730] outline-none focus:ring-2 focus:ring-violet-200"
                  />
                </label>
              )}

              {lessonContentType === "info" && (
                <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-4">
                  <label className="block text-sm font-medium leading-5 text-slate-700">
                    Isi Informasi / Pengumuman *
                    <textarea
                      required
                      rows={5}
                      value={lessonDescription}
                      onChange={(event) => setLessonDescription(event.target.value)}
                      placeholder="Tuliskan informasi penting yang perlu diketahui peserta..."
                      className="mt-1.5 min-h-[140px] w-full rounded-xl border border-sky-100 bg-white px-4 py-3 text-sm leading-7 text-[#1B1730] outline-none focus:ring-2 focus:ring-sky-200"
                    />
                  </label>
                  <p className="mt-2 text-[11px] leading-5 text-sky-800">
                    Informasi akan ditampilkan sebagai kartu pengumuman khusus di halaman belajar peserta.
                  </p>
                </div>
              )}

              {lessonContentType === "link" && (
                <div className="rounded-2xl border border-slate-100 p-4">
                  <label className="block text-sm font-medium leading-5 text-slate-700">
                    URL Tujuan *
                    <input
                      required
                      type="url"
                      value={videoUrl}
                      onChange={(event) => setVideoUrl(event.target.value)}
                      placeholder="https://chat.whatsapp.com/..."
                      className="mt-1.5 h-12 w-full rounded-xl border-0 bg-[#F7F6FC] px-4 text-sm text-[#1B1730] outline-none focus:ring-2 focus:ring-violet-200"
                    />
                  </label>
                  <label className="mt-4 block text-sm font-medium leading-5 text-slate-700">
                    Keterangan (opsional)
                    <textarea
                      rows={3}
                      value={lessonDescription}
                      onChange={(event) => setLessonDescription(event.target.value)}
                      placeholder="Jelaskan tujuan tautan ini kepada peserta..."
                      className="mt-1.5 min-h-[90px] w-full rounded-xl border-0 bg-[#F7F6FC] px-4 py-3 text-sm leading-6 text-[#1B1730] outline-none focus:ring-2 focus:ring-violet-200"
                    />
                  </label>
                </div>
              )}

              {lessonContentType === "pdf" && (
                <div className="rounded-2xl border border-slate-100 p-4">
                  <label className="block text-sm font-medium leading-5 text-slate-700">
                    Upload Dokumen PDF *
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      onChange={(event) => setSelectedLessonPdf(event.target.files?.[0] ?? null)}
                      className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-violet-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-violet-800"
                    />
                  </label>
                  <p className="mt-2 text-[11px] text-slate-500">Format PDF, maksimal 20 MB.</p>
                  {(selectedLessonPdf?.name || existingLessonPdfName) && (
                    <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                      {selectedLessonPdf?.name ?? `File tersimpan: ${existingLessonPdfName}`}
                    </p>
                  )}
                  <label className="mt-4 block text-sm font-medium leading-5 text-slate-700">
                    Keterangan dokumen (opsional)
                    <textarea
                      rows={3}
                      value={lessonDescription}
                      onChange={(event) => setLessonDescription(event.target.value)}
                      placeholder="Jelaskan isi atau tujuan dokumen..."
                      className="mt-1.5 min-h-[90px] w-full rounded-xl border-0 bg-[#F7F6FC] px-4 py-3 text-sm leading-6 text-[#1B1730] outline-none focus:ring-2 focus:ring-violet-200"
                    />
                  </label>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>Status Publikasi
                  <select value={lessonStatus} onChange={(event) => setLessonStatus(event.target.value as PublicationStatus)} className={inputClass}>
                    <option value="published">Dipublikasikan</option>
                    <option value="draft">Draft</option>
                  </select>
                </label>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-violet-100 bg-violet-50 px-4 py-3.5">
                  <input
                    type="checkbox"
                    checked={isPreview}
                    onChange={(event) => setIsPreview(event.target.checked)}
                    className="h-4 w-4 accent-violet-700"
                  />
                  <span className="flex items-center gap-2 text-sm font-medium text-violet-800">
                    <Eye size={16} />
                    Materi Preview
                  </span>
                </label>
              </div>

              <p className="text-xs text-slate-500">Materi yang dipublikasikan langsung tersedia bagi peserta kelas sesuai hak akses. Draft hanya tersedia di pengelolaan materi.</p>

              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (!saving) {
                      setLessonEditor(false);
                      setSelectedLessonPdf(null);
                      setError("");
                    }
                  }}
                  disabled={saving || refreshing}
                  className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 sm:w-auto"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || refreshing}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#6D28D9] px-5 text-sm font-semibold text-white shadow-lg shadow-violet-700/20 disabled:opacity-60 sm:w-auto"
                >
                  {saving ? <RefreshCw size={17} className="animate-spin" /> : <CheckCircle2 size={17} />}
                  {saving ? "Menyimpan..." : editingLesson ? "Simpan Perubahan" : "Tambah Materi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


      {contentEditor && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-sm">
          <form onSubmit={saveContent} className="my-5 w-full max-w-[560px] rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-violet-700">Bab & Materi</p><h3 className="mt-1 text-lg font-extrabold text-slate-900">{editingContent ? "Edit Mini Materi" : "Tambah Mini Materi"}</h3></div>
              <button type="button" onClick={() => { if (!saving) setContentEditor(false); }} className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 text-slate-500"><X size={15} /></button>
            </div>
            {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
            <div className="mt-5 space-y-4">
              <label className={labelClass}>Judul Mini Materi *<input required maxLength={180} value={contentTitle} onChange={(event) => setContentTitle(event.target.value)} className={inputClass} /></label>
              <label className={labelClass}>Jenis Konten<select value={contentType} onChange={(event) => { setContentType(event.target.value as ContentType); setSelectedFile(null); }} className={inputClass}>{contentTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
              {["text", "callout"].includes(contentType) && <label className={labelClass}>Isi konten *<textarea rows={5} value={contentBody} onChange={(event) => setContentBody(event.target.value)} className="mt-1.5 min-h-[132px] w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm font-normal leading-6 outline-none placeholder:text-sm placeholder:font-normal placeholder:text-slate-400 focus:border-violet-500" /></label>}
              {["tiktok", "youtube"].includes(contentType) && <label className={labelClass}>URL video *<input required type="url" value={mediaUrl} onChange={(event) => setMediaUrl(event.target.value)} className={inputClass} placeholder="https://" /></label>}
              {["image", "pdf", "audio"].includes(contentType) && (
                <div className="space-y-2">
                  <label className={labelClass}>Upload file (maks. 20 MB)<input type="file" accept={contentType === "image" ? ".jpg,.jpeg,.png,.webp" : contentType === "pdf" ? ".pdf" : ".mp3,.wav,.ogg"} onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)} className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-normal file:mr-3 file:rounded-lg file:border-0 file:bg-violet-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-violet-800" /></label>
                  <label className={labelClass}>Atau URL file<input type="url" value={mediaUrl} onChange={(event) => setMediaUrl(event.target.value)} className={inputClass} placeholder="https://" /></label>
                </div>
              )}
              {contentType === "link" && <><label className={labelClass}>URL tautan *<input required type="url" value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} className={inputClass} placeholder="https://" /></label><label className={labelClass}>Label tautan<input value={linkLabel} onChange={(event) => setLinkLabel(event.target.value)} className={inputClass} placeholder="Buka referensi" /></label></>}
              <label className={labelClass}>Status Publikasi
                <select value={contentStatus} onChange={(event) => setContentStatus(event.target.value as PublicationStatus)} className={inputClass}>
                  <option value="published">Dipublikasikan</option>
                  <option value="draft">Draft</option>
                </select>
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => { if (!saving) setContentEditor(false); }} className="h-11 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-600">Batal</button><button disabled={saving || refreshing} className="h-11 rounded-xl bg-violet-700 px-5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Menyimpan..." : "Simpan Mini Materi"}</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
