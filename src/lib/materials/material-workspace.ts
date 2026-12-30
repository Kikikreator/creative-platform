"use client";

import { useEffect, useRef } from "react";
import type { createClient } from "@/lib/supabase/client";

type Db = ReturnType<typeof createClient>;
export type MaterialAction =
  | "save_section" | "save_lesson" | "save_content"
  | "delete_section" | "delete_lesson" | "delete_content"
  | "move_section" | "move_lesson" | "reorder_sections" | "reorder_lessons"
  | "reorder_contents" | "restore_legacy";

export type MaterialSnapshot<S, L, C, D = never> = {
  sections: S[];
  lessons: L[];
  contents: C[];
  legacy_drafts: D[];
  revision: string;
  active_enrollments: number;
};
export type MaterialEdit<T> = { revision: string; row: T | null };

export function materialError(error: unknown, fallback = "Terjadi kesalahan. Coba kembali.") {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") return error.message;
  return fallback;
}
export function isMaterialAccessError(error: unknown) {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === "42501");
}

export function isMaterialConflict(error: unknown) {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === "40001");
}

export async function readMaterialWorkspace<S, L, C, D = never>(db: Db, courseId: string) {
  const { data, error } = await db.rpc("material_workspace_read", { p_course_id: courseId });
  if (error) throw error;
  const payload = data as MaterialSnapshot<S, L, C, D> | null;
  if (!payload || typeof payload.revision !== "string" || !Array.isArray(payload.sections) || !Array.isArray(payload.lessons) || !Array.isArray(payload.contents)) {
    throw new Error("Data kurikulum belum dapat diverifikasi. Pastikan migrasi sinkronisasi sudah dijalankan.");
  }
  return payload;
}

export async function writeMaterialWorkspace(db: Db, courseId: string, action: MaterialAction, data: object, row: object | null, revision: string) {
  if (!courseId || !revision) throw new Error("Muat ulang kurikulum sebelum menyimpan perubahan.");
  const { error } = await db.rpc("material_workspace_write", {
    p_course_id: courseId, p_action: action, p_data: data,
    p_expected: row, p_revision: revision,
  });
  if (error) throw error;
}

// Hanya objek yang diklaim atomik oleh database boleh dihapus melalui Storage.
// Jangan pernah menghapus file langsung dari catch penyimpanan: commit bisa
// berhasil meskipun respons jaringan terputus.
const cleanupLastAttempt = new Map<string, number>();
const cleanupRunning = new Set<string>();
export async function sweepUnusedMaterialFiles(db: Db, courseId: string) {
  if (!courseId || cleanupRunning.has(courseId) || Date.now() - (cleanupLastAttempt.get(courseId) ?? 0) < 5 * 60_000) return;
  cleanupRunning.add(courseId);
  cleanupLastAttempt.set(courseId, Date.now());
  try {
    const { data, error } = await db.rpc("material_gc_claim", { p_course_id: courseId });
    if (error || !Array.isArray(data) || data.length === 0) return;
    const paths = data.filter((path): path is string => typeof path === "string" && path.startsWith(`courses/${courseId}/lessons/`));
    if (paths.length) await db.storage.from("learning-resources").remove(paths);
  } catch {
    // Retensi aman: kegagalan GC tidak mengganggu editor dan akan dicoba ulang.
  } finally {
    cleanupRunning.delete(courseId);
  }
}

// Polling ringan + focus/visibility, tanpa wajib mengaktifkan publication Realtime.
// Pause saat form/modal sedang diedit; setiap form tetap membawa revision saat dibuka.
export function useMaterialAutoSync(courseId: string, paused: boolean, refresh: () => Promise<void>) {
  const latest = useRef({ paused, refresh });
  latest.current = { paused, refresh };
  useEffect(() => {
    if (!courseId) return;
    let disposed = false;
    let pending = false;
    const tick = async () => {
      if (disposed || pending || latest.current.paused || document.visibilityState !== "visible") return;
      pending = true;
      try { await latest.current.refresh(); } catch { /* retry on next visible tick */ } finally { pending = false; }
    };
    const onVisibility = () => { if (document.visibilityState === "visible") void tick(); };
    const timer = window.setInterval(() => { void tick(); }, 15_000);
    window.addEventListener("focus", onVisibility);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", onVisibility);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [courseId]);
}
