"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  Download,
  Eye,
  Filter,
  Globe,
  LogIn,
  RefreshCw,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import type {
  ActivityProfile,
  PlatformActivityLog,
} from "@/lib/analytics/platform-activity";

type Props = {
  logs: PlatformActivityLog[];
  profiles: ActivityProfile[];
  error: string | null;
  mode: "overview" | "logs";
};

type RangeKey = "24h" | "7d" | "30d";
type RoleKey = "admin" | "instructor" | "member";
type EventFilter =
  | "all"
  | "page_view"
  | "lesson_open"
  | "lesson_complete"
  | "task_open"
  | "login";

type TrendBucket = {
  key: string;
  label: string;
  rangeHint: string;
  learning: number;
  browsing: number;
  total: number;
};

const RANGE_OPTIONS: Array<{
  key: RangeKey;
  label: string;
  shortLabel: string;
  ms: number;
}> = [
  { key: "24h", label: "24 jam", shortLabel: "24 jam terakhir", ms: 24 * 60 * 60 * 1000 },
  { key: "7d", label: "7 hari", shortLabel: "7 hari terakhir", ms: 7 * 24 * 60 * 60 * 1000 },
  { key: "30d", label: "30 hari", shortLabel: "30 hari terakhir", ms: 30 * 24 * 60 * 60 * 1000 },
];

const LEARNING_EVENTS = new Set([
  "lesson_open",
  "lesson_complete",
  "task_open",
]);

function eventLabel(type: string) {
  const labels: Record<string, string> = {
    page_view: "Membuka halaman",
    lesson_open: "Membuka materi",
    task_open: "Membuka tugas",
    lesson_complete: "Menyelesaikan materi",
    login: "Login ke akun",
  };
  return labels[type] ?? type;
}

function eventBadgeStyle(type: string) {
  switch (type) {
    case "lesson_complete":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "lesson_open":
      return "border-violet-200 bg-violet-50 text-violet-700";
    case "task_open":
      return "border-amber-200 bg-amber-50 text-amber-700";
    case "login":
      return "border-sky-200 bg-sky-50 text-sky-700";
    default:
      return "border-slate-200 bg-slate-50 text-slate-600";
  }
}

function resolveUserRole(
  profile: ActivityProfile | undefined,
  path: string | null,
): RoleKey {
  if (profile?.role) return profile.role;
  if (path?.startsWith("/admin")) return "admin";
  if (path?.startsWith("/mentor")) return "instructor";
  return "member";
}

function roleLabel(role: RoleKey) {
  if (role === "admin") return "Admin";
  if (role === "instructor") return "Mentor";
  return "Member";
}

function roleBadgeStyle(role: RoleKey) {
  if (role === "admin") {
    return "border-violet-200 bg-violet-50 text-violet-800";
  }
  if (role === "instructor") {
    return "border-sky-200 bg-sky-50 text-sky-700";
  }
  return "border-slate-200 bg-slate-50 text-slate-600";
}

function resolveUserName(
  profile: ActivityProfile | undefined,
  role: RoleKey,
) {
  const fullName = profile?.full_name?.trim();
  if (fullName) return fullName;
  if (role === "admin") return "Administrator";
  if (role === "instructor") return "Mentor";
  return "Member";
}

function slugToTitle(slug: string) {
  return slug
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function formatReadablePath(path: string | null) {
  if (!path) return "Halaman tidak diketahui";
  if (path === "/") return "Beranda";
  if (path === "/dashboard") return "Dashboard Member";
  if (path === "/dashboard/sertifikat") return "Sertifikat Member";
  if (path === "/kelas" || path === "/kelas-desain") return "Katalog Kelas";
  if (path === "/login") return "Halaman Login";
  if (path === "/register") return "Halaman Daftar";
  if (path.startsWith("/checkout")) return "Halaman Checkout";

  const belajarMatch = path.match(/^\/kelas\/([^/]+)\/belajar/);
  if (belajarMatch) {
    return `Ruang Belajar · ${slugToTitle(belajarMatch[1])}`;
  }

  const kelasMatch = path.match(/^\/kelas\/([^/]+)$/);
  if (kelasMatch) {
    return `Detail Kelas · ${slugToTitle(kelasMatch[1])}`;
  }

  if (path.startsWith("/mentor")) {
    const sub = path.replace(/^\/mentor\/?/, "");
    return sub
      ? `Panel Mentor · ${slugToTitle(sub.split("/")[0])}`
      : "Dashboard Mentor";
  }

  if (path.startsWith("/admin")) {
    const sub = path.replace(/^\/admin\/?/, "");
    return sub
      ? `Panel Admin · ${slugToTitle(sub.split("/")[0])}`
      : "Dashboard Admin";
  }

  return path;
}

function isAdminPath(path: string | null) {
  return Boolean(path && path.startsWith("/admin"));
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatTimeWithSeconds(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

function formatShortDay(date: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
  }).format(date);
}

function getInitial(name: string) {
  return name.trim().charAt(0).toUpperCase() || "M";
}

function escapeCsvCell(value: string) {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

function buildTrendBuckets(
  logs: PlatformActivityLog[],
  rangeKey: RangeKey,
  nowMs: number,
): TrendBucket[] {
  const now = new Date(nowMs);
  const slots: Array<{
    key: string;
    label: string;
    rangeHint: string;
    startMs: number;
    endMs: number;
  }> = [];

  if (rangeKey === "24h") {
    const stepMs = 4 * 60 * 60 * 1000;
    const endMs = nowMs;
    const startMs = endMs - 24 * 60 * 60 * 1000;

    for (let i = 0; i < 6; i += 1) {
      const s = startMs + i * stepMs;
      const e = i === 5 ? endMs : s + stepMs - 1;
      const sDate = new Date(s);
      const eDate = new Date(e);
      const sLabel = `${String(sDate.getHours()).padStart(2, "0")}.00`;
      const eLabel = `${String(eDate.getHours()).padStart(2, "0")}.59`;
      slots.push({
        key: `h-${i}`,
        label: sLabel,
        rangeHint: `${sLabel} – ${eLabel}`,
        startMs: s,
        endMs: e,
      });
    }
  } else if (rangeKey === "7d") {
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      0,
      0,
      0,
      0,
    );
    for (let offset = 6; offset >= 0; offset -= 1) {
      const dayStart = new Date(todayStart);
      dayStart.setDate(todayStart.getDate() - offset);
      const dayEnd = new Date(dayStart);
      dayEnd.setHours(23, 59, 59, 999);
      const label = formatShortDay(dayStart);
      slots.push({
        key: `d-${offset}`,
        label,
        rangeHint: label,
        startMs: dayStart.getTime(),
        endMs: dayEnd.getTime(),
      });
    }
  } else {
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      0,
      0,
      0,
      0,
    );
    const firstDay = new Date(todayStart);
    firstDay.setDate(todayStart.getDate() - 29);

    for (let i = 0; i < 10; i += 1) {
      const start = new Date(firstDay);
      start.setDate(firstDay.getDate() + i * 3);
      const end = new Date(start);
      end.setDate(start.getDate() + 2);
      end.setHours(23, 59, 59, 999);

      const label = formatShortDay(start);
      const hint = `${formatShortDay(start)} – ${formatShortDay(end)}`;
      slots.push({
        key: `b-${i}`,
        label,
        rangeHint: hint,
        startMs: start.getTime(),
        endMs: end.getTime(),
      });
    }
  }

  return slots.map((slot) => {
    let learning = 0;
    let browsing = 0;

    for (const log of logs) {
      const ts = new Date(log.created_at).getTime();
      if (!Number.isFinite(ts) || ts < slot.startMs || ts > slot.endMs) {
        continue;
      }
      if (LEARNING_EVENTS.has(log.event_type)) {
        learning += 1;
      } else {
        browsing += 1;
      }
    }

    return {
      key: slot.key,
      label: slot.label,
      rangeHint: slot.rangeHint,
      learning,
      browsing,
      total: learning + browsing,
    };
  });
}

export default function ActivityDashboard({
  logs,
  profiles,
  error,
  mode,
}: Props) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();

  const [rangeKey, setRangeKey] = useState<RangeKey>(
    mode === "overview" ? "7d" : "30d",
  );
  const [hideAdminActivity, setHideAdminActivity] = useState(
    mode === "overview",
  );
  const [search, setSearch] = useState("");
  const [eventFilter, setEventFilter] = useState<EventFilter>("all");
  const [userFilter, setUserFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState<PlatformActivityLog | null>(
    null,
  );

  const profileMap = useMemo(
    () => new Map(profiles.map((profile) => [profile.id, profile])),
    [profiles],
  );

  const selectedRange =
    RANGE_OPTIONS.find((item) => item.key === rangeKey) ?? RANGE_OPTIONS[1];

  const referenceNowMs = useMemo(() => {
    const latestLogMs = logs.reduce((max, item) => {
      const ts = new Date(item.created_at).getTime();
      return Number.isFinite(ts) && ts > max ? ts : max;
    }, 0);
    return Math.max(Date.now(), latestLogMs);
  }, [logs]);

  const scopedLogs = useMemo(() => {
    const cutoff = referenceNowMs - selectedRange.ms;
    return logs.filter((log) => {
      const ts = new Date(log.created_at).getTime();
      if (!Number.isFinite(ts) || ts < cutoff) return false;
      if (mode === "logs") {
        const profile = profileMap.get(log.user_id);
        const role = resolveUserRole(profile, log.path);
        if (role !== "member") return false;
        if (log.path?.startsWith("/admin") || log.path?.startsWith("/mentor")) {
          return false;
        }
        return true;
      }
      if (mode === "overview" && hideAdminActivity && isAdminPath(log.path)) {
        return false;
      }
      return true;
    });
  }, [logs, referenceNowMs, selectedRange.ms, mode, hideAdminActivity, profileMap]);

  const adminActivityCount = useMemo(() => {
    const cutoff = referenceNowMs - selectedRange.ms;
    return logs.filter((log) => {
      const ts = new Date(log.created_at).getTime();
      return Number.isFinite(ts) && ts >= cutoff && isAdminPath(log.path);
    }).length;
  }, [logs, referenceNowMs, selectedRange.ms]);

  // Daftar pengguna unik untuk dropdown filter di Log Aktivitas
  const userOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; role: RoleKey }>();
    for (const log of scopedLogs) {
      if (map.has(log.user_id)) continue;
      const profile = profileMap.get(log.user_id);
      const role = resolveUserRole(profile, log.path);
      map.set(log.user_id, {
        id: log.user_id,
        name: resolveUserName(profile, role),
        role,
      });
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name, "id-ID"),
    );
  }, [scopedLogs, profileMap]);

  // KPI metrics (dipakai di Analisis Platform)
  const metrics = useMemo(() => {
    const uniqueUsers = new Set<string>();
    const learningUsers = new Set<string>();
    let lessonOpen = 0;
    let lessonComplete = 0;
    let taskOpen = 0;
    let pageViews = 0;
    let logins = 0;

    for (const log of scopedLogs) {
      uniqueUsers.add(log.user_id);
      if (LEARNING_EVENTS.has(log.event_type)) {
        learningUsers.add(log.user_id);
      }

      if (log.event_type === "lesson_open") lessonOpen += 1;
      else if (log.event_type === "lesson_complete") lessonComplete += 1;
      else if (log.event_type === "task_open") taskOpen += 1;
      else if (log.event_type === "page_view") pageViews += 1;
      else if (log.event_type === "login") logins += 1;
    }

    const totalLearning = lessonOpen + lessonComplete + taskOpen;
    const activeUsersCount = uniqueUsers.size;
    const learningRate =
      activeUsersCount > 0
        ? Math.round((learningUsers.size / activeUsersCount) * 100)
        : 0;
    const avgPerUser =
      activeUsersCount > 0
        ? (scopedLogs.length / activeUsersCount).toFixed(1)
        : "0";

    return {
      activeUsersCount,
      learningUsersCount: learningUsers.size,
      learningRate,
      totalLearning,
      lessonOpen,
      lessonComplete,
      taskOpen,
      pageViews,
      logins,
      totalEvents: scopedLogs.length,
      avgPerUser,
    };
  }, [scopedLogs]);

  const trendBuckets = useMemo(
    () => buildTrendBuckets(scopedLogs, rangeKey, referenceNowMs),
    [scopedLogs, rangeKey, referenceNowMs],
  );

  const maxTrendBucket = Math.max(
    ...trendBuckets.map((item) => item.total),
    1,
  );

  const topPages = useMemo(() => {
    const map = new Map<
      string,
      { path: string; label: string; count: number; users: Set<string> }
    >();

    for (const log of scopedLogs) {
      const rawPath = log.path || "/";
      const existing = map.get(rawPath);
      if (existing) {
        existing.count += 1;
        existing.users.add(log.user_id);
      } else {
        map.set(rawPath, {
          path: rawPath,
          label: formatReadablePath(rawPath),
          count: 1,
          users: new Set([log.user_id]),
        });
      }
    }

    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [scopedLogs]);

  const maxPageCount = Math.max(...topPages.map((p) => p.count), 1);

  const activeUsersSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        userId: string;
        name: string;
        phone: string;
        role: RoleKey;
        learningCount: number;
        pageViewCount: number;
        totalCount: number;
        lastPath: string | null;
        lastActiveAt: string;
      }
    >();

    for (const log of scopedLogs) {
      const existing = map.get(log.user_id);
      const isLearning = LEARNING_EVENTS.has(log.event_type);
      const isPageView = log.event_type === "page_view";

      if (existing) {
        existing.totalCount += 1;
        if (isLearning) existing.learningCount += 1;
        if (isPageView) existing.pageViewCount += 1;
        if (
          new Date(log.created_at).getTime() >
          new Date(existing.lastActiveAt).getTime()
        ) {
          existing.lastActiveAt = log.created_at;
          existing.lastPath = log.path;
        }
      } else {
        const profile = profileMap.get(log.user_id);
        const role = resolveUserRole(profile, log.path);
        map.set(log.user_id, {
          userId: log.user_id,
          name: resolveUserName(profile, role),
          phone: profile?.phone?.trim() || "Nomor belum diisi",
          role,
          learningCount: isLearning ? 1 : 0,
          pageViewCount: isPageView ? 1 : 0,
          totalCount: 1,
          lastPath: log.path,
          lastActiveAt: log.created_at,
        });
      }
    }

    return Array.from(map.values()).sort(
      (a, b) =>
        b.learningCount - a.learningCount ||
        b.totalCount - a.totalCount ||
        new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime(),
    );
  }, [scopedLogs, profileMap]);

  const activityBreakdown = useMemo(() => {
    const items = [
      {
        key: "lesson_open",
        label: "Membuka materi",
        count: metrics.lessonOpen,
        color: "bg-violet-600",
        icon: BookOpen,
      },
      {
        key: "lesson_complete",
        label: "Menyelesaikan materi",
        count: metrics.lessonComplete,
        color: "bg-emerald-500",
        icon: CheckCircle2,
      },
      {
        key: "task_open",
        label: "Membuka tugas",
        count: metrics.taskOpen,
        color: "bg-amber-500",
        icon: ClipboardList,
      },
      {
        key: "page_view",
        label: "Membuka halaman",
        count: metrics.pageViews,
        color: "bg-indigo-500",
        icon: Eye,
      },
      {
        key: "login",
        label: "Login ke akun",
        count: metrics.logins,
        color: "bg-sky-500",
        icon: LogIn,
      },
    ];
    return items.sort((a, b) => b.count - a.count);
  }, [metrics]);

  // Filtered logs for Log Aktivitas mode (khusus member)
  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedLogs.filter((log) => {
      const profile = profileMap.get(log.user_id);
      const role = resolveUserRole(profile, log.path);

      if (eventFilter !== "all" && log.event_type !== eventFilter) return false;
      if (userFilter !== "all" && log.user_id !== userFilter) return false;

      if (!q) return true;
      const userName = resolveUserName(profile, role);
      const haystack = [
        String(log.id),
        userName,
        profile?.phone ?? "",
        log.user_id,
        eventLabel(log.event_type),
        formatReadablePath(log.path),
        log.path ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [scopedLogs, eventFilter, userFilter, search, profileMap]);

  const pageSize = 25;
  const pageCount = Math.max(1, Math.ceil(filteredLogs.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const paginatedLogs = filteredLogs.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  const hasActiveLogFilters = Boolean(
    search.trim() || eventFilter !== "all" || userFilter !== "all",
  );

  useEffect(() => {
    if (!selectedLog) return;
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedLog(null);
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [selectedLog]);

  function handleRefresh() {
    startRefresh(() => {
      router.refresh();
    });
  }

  function handleExportCsv() {
    const headers = [
      "ID Log",
      "Waktu",
      "Member",
      "Aktivitas",
      "Halaman",
      "Path",
    ];
    const rows = filteredLogs.map((log) => {
      const profile = profileMap.get(log.user_id);
      return [
        String(log.id),
        formatTimeWithSeconds(log.created_at),
        resolveUserName(profile, "member"),
        eventLabel(log.event_type),
        formatReadablePath(log.path),
        log.path || "",
      ]
        .map(escapeCsvCell)
        .join(",");
    });

    const csv = [headers.map(escapeCsvCell).join(","), ...rows].join("\n");
    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `log-aktivitas-${rangeKey}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  // ====================================================
  // MODE: LOG AKTIVITAS (AUDIT TRAIL SISTEM)
  // ====================================================
  if (mode === "logs") {
    const selectedProfile = selectedLog
      ? profileMap.get(selectedLog.user_id)
      : undefined;
    const selectedRole = selectedLog
      ? resolveUserRole(selectedProfile, selectedLog.path)
      : "member";
    const selectedUserName = selectedLog
      ? resolveUserName(selectedProfile, selectedRole)
      : "";
    const selectedMetaEntries = selectedLog?.metadata
      ? Object.entries(selectedLog.metadata).filter(
          ([, val]) => val !== null && val !== undefined && val !== "",
        )
      : [];

    return (
      <div className="space-y-5 pb-8">
        {/* HEADER */}
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[#241638]">
              Log Aktivitas
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">
              Rekam jejak khusus aktivitas member di halaman pembelajaran dan
              kelas (aktivitas admin & mentor tidak ditampilkan).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Period selector */}
            <div
              role="group"
              aria-label="Pilih rentang waktu log"
              className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
            >
              {RANGE_OPTIONS.map((option) => {
                const active = rangeKey === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setRangeKey(option.key);
                      setPage(1);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition ${
                      active
                        ? "bg-[#260047] text-white shadow-sm"
                        : "text-slate-600 hover:bg-slate-50 hover:text-[#241638]"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            {/* Export CSV */}
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredLogs.length === 0}
              title="Unduh log aktivitas sebagai CSV"
              aria-label="Ekspor log aktivitas CSV"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download size={14} />
              <span>Ekspor CSV</span>
            </button>

            {/* Refresh */}
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              title="Perbarui log"
              aria-label="Perbarui log aktivitas"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#260047] shadow-sm transition hover:bg-violet-50 disabled:opacity-60"
            >
              <RefreshCw
                size={15}
                className={refreshing ? "animate-spin" : ""}
              />
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-800"
          >
            Data log aktivitas belum dapat dimuat: {error}.
          </div>
        )}

        {/* AUDIT LOG TABLE PANEL */}
        <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-[0_8px_30px_rgba(29,20,54,0.045)]">
          {/* FILTER TOOLBAR */}
          <div className="space-y-3 border-b border-slate-100 p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
              {/* Search */}
              <div className="relative sm:col-span-2 lg:col-span-5">
                <Search
                  size={15}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Cari nama member, halaman, path, ID..."
                  aria-label="Cari log aktivitas member"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-xs text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:ring-2 focus:ring-violet-100"
                  style={{ paddingLeft: 40 }}
                />
              </div>

              {/* Event filter */}
              <div className="lg:col-span-3">
                <select
                  value={eventFilter}
                  onChange={(event) => {
                    setEventFilter(event.target.value as EventFilter);
                    setPage(1);
                  }}
                  aria-label="Filter jenis aktivitas"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-700 outline-none focus:border-violet-500 focus:bg-white"
                >
                  <option value="all">Semua aktivitas</option>
                  <option value="page_view">Membuka halaman</option>
                  <option value="lesson_open">Membuka materi</option>
                  <option value="lesson_complete">Menyelesaikan materi</option>
                  <option value="task_open">Membuka tugas</option>
                  <option value="login">Login ke akun</option>
                </select>
              </div>

              {/* Member filter */}
              <div className="lg:col-span-4">
                <select
                  value={userFilter}
                  onChange={(event) => {
                    setUserFilter(event.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter member tertentu"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-700 outline-none focus:border-violet-500 focus:bg-white"
                >
                  <option value="all">Semua member ({userOptions.length})</option>
                  {userOptions.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                Ditemukan{" "}
                <strong className="font-bold text-slate-700">
                  {filteredLogs.length.toLocaleString("id-ID")}
                </strong>{" "}
                catatan dalam {selectedRange.shortLabel}
              </span>

              {hasActiveLogFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setEventFilter("all");
                    setUserFilter("all");
                    setPage(1);
                  }}
                  aria-label="Reset semua filter log"
                  className="text-[11px] font-bold text-violet-700 hover:text-violet-900"
                >
                  Reset filter
                </button>
              )}
            </div>
          </div>

          {/* TABLE (DESKTOP) */}
          {paginatedLogs.length === 0 ? (
            <div className="px-5 py-14 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <Activity size={20} />
              </span>
              <p className="mt-3 text-xs font-bold text-slate-700">
                Tidak ada log aktivitas
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                Coba ubah rentang waktu atau filter yang dipilih.
              </p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[820px] border-collapse text-left">
                  <thead>
                    <tr className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-5 py-3.5">Waktu</th>
                      <th className="px-4 py-3.5">Member</th>
                      <th className="px-4 py-3.5">Aktivitas</th>
                      <th className="px-4 py-3.5">Halaman / Target</th>
                      <th className="px-5 py-3.5 text-right">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedLogs.map((log) => {
                      const profile = profileMap.get(log.user_id);
                      const role = resolveUserRole(profile, log.path);
                      const userName = resolveUserName(profile, role);

                      return (
                        <tr
                          key={log.id}
                          className="transition hover:bg-violet-50/30"
                        >
                          <td className="whitespace-nowrap px-5 py-3.5 text-[11px] tabular-nums text-slate-500">
                            {formatTime(log.created_at)}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-[11px] font-bold text-violet-700">
                                {getInitial(userName)}
                              </div>
                              <div className="min-w-0">
                                <p className="max-w-[160px] truncate text-xs font-bold text-[#241638]">
                                  {userName}
                                </p>
                                <span
                                  className={`mt-0.5 inline-flex rounded-full border px-2 py-0.5 text-[9px] font-bold ${roleBadgeStyle(role)}`}
                                >
                                  {roleLabel(role)}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold ${eventBadgeStyle(log.event_type)}`}
                            >
                              {eventLabel(log.event_type)}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="max-w-[260px] truncate text-xs font-semibold text-slate-700">
                              {formatReadablePath(log.path)}
                            </p>
                            <p className="mt-0.5 max-w-[260px] truncate font-mono text-[10px] text-slate-400">
                              {log.path || "—"}
                            </p>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedLog(log)}
                              aria-label={`Lihat detail log ${log.id}`}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-600 transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-800"
                            >
                              <Eye size={13} />
                              Detail
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* MOBILE CARDS */}
              <div className="divide-y divide-slate-100 md:hidden">
                {paginatedLogs.map((log) => {
                  const profile = profileMap.get(log.user_id);
                  const role = resolveUserRole(profile, log.path);
                  const userName = resolveUserName(profile, role);

                  return (
                    <button
                      key={log.id}
                      type="button"
                      onClick={() => setSelectedLog(log)}
                      aria-label={`Detail log ${userName}`}
                      className="block w-full px-4 py-3.5 text-left transition hover:bg-violet-50/30"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-[11px] font-bold text-violet-700">
                            {getInitial(userName)}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#241638]">
                              {userName}
                            </p>
                            <span
                              className={`mt-0.5 inline-flex rounded-full border px-2 py-0.5 text-[9px] font-bold ${roleBadgeStyle(role)}`}
                            >
                              {roleLabel(role)}
                            </span>
                          </div>
                        </div>
                        <span className="shrink-0 text-[10px] tabular-nums text-slate-400">
                          {formatTime(log.created_at)}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[9px] font-semibold ${eventBadgeStyle(log.event_type)}`}
                        >
                          {eventLabel(log.event_type)}
                        </span>
                        <span className="truncate text-[11px] font-medium text-slate-600">
                          {formatReadablePath(log.path)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* PAGINATION FOOTER */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5">
                <p className="text-[11px] text-slate-500">
                  Menampilkan {(currentPage - 1) * pageSize + 1}–
                  {Math.min(currentPage * pageSize, filteredLogs.length)} dari{" "}
                  {filteredLogs.length.toLocaleString("id-ID")} catatan
                </p>

                {pageCount > 1 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPage(Math.max(1, currentPage - 1))}
                      disabled={currentPage <= 1}
                      aria-label="Halaman sebelumnya"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ChevronLeft size={15} />
                    </button>
                    <span className="text-[11px] font-semibold tabular-nums text-slate-600">
                      {currentPage} / {pageCount}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPage(Math.min(pageCount, currentPage + 1))
                      }
                      disabled={currentPage >= pageCount}
                      aria-label="Halaman berikutnya"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ChevronRight size={15} />
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </section>

        {/* LOG DETAIL MODAL */}
        {selectedLog && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-[#16072b]/55 p-3 backdrop-blur-sm sm:p-5"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setSelectedLog(null);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="log-detail-title"
              className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-violet-700">
                    Log #{selectedLog.id}
                  </p>
                  <h3
                    id="log-detail-title"
                    className="mt-1 text-base font-bold text-[#241638]"
                  >
                    Detail Aktivitas Sistem
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedLog(null)}
                  aria-label="Tutup detail log"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500 transition hover:bg-slate-200"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-xs font-bold text-violet-800">
                      {getInitial(selectedUserName)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#241638]">
                        {selectedUserName}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {selectedProfile?.phone || "Nomor belum diisi"}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold ${roleBadgeStyle(selectedRole)}`}
                  >
                    {roleLabel(selectedRole)}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-[10px] text-slate-400">Jenis aktivitas</p>
                    <div className="mt-1.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${eventBadgeStyle(selectedLog.event_type)}`}
                      >
                        {eventLabel(selectedLog.event_type)}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-[10px] text-slate-400">Waktu tercatat</p>
                    <p className="mt-1.5 text-xs font-semibold text-slate-700">
                      {formatTimeWithSeconds(selectedLog.created_at)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2">
                    <p className="text-[10px] text-slate-400">Halaman / Target</p>
                    <p className="mt-1 text-xs font-bold text-slate-800">
                      {formatReadablePath(selectedLog.path)}
                    </p>
                    <p className="mt-1 break-all font-mono text-[10px] text-slate-500">
                      {selectedLog.path || "—"}
                    </p>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2">
                    <p className="text-[10px] text-slate-400">User ID</p>
                    <p className="mt-1 break-all font-mono text-[11px] text-slate-700">
                      {selectedLog.user_id}
                    </p>
                  </div>
                </div>

                {selectedMetaEntries.length > 0 && (
                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Metadata Tambahan
                    </p>
                    <div className="mt-2 space-y-1.5">
                      {selectedMetaEntries.map(([key, val]) => (
                        <div
                          key={key}
                          className="flex items-start justify-between gap-3 text-[11px]"
                        >
                          <span className="font-mono text-slate-500">{key}</span>
                          <span className="break-all text-right font-mono font-semibold text-slate-700">
                            {typeof val === "object"
                              ? JSON.stringify(val)
                              : String(val)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setSelectedLog(null)}
                  aria-label="Tutup modal detail"
                  className="h-9 rounded-xl bg-[#260047] px-4 text-xs font-semibold text-white transition hover:bg-[#3B1260]"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ====================================================
  // MODE: ANALISIS PLATFORM (OVERVIEW)
  // ====================================================
  return (
    <div className="space-y-6 pb-8">
      {/* HEADER + CONTROLS */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#241638]">
            Analisis Platform
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">
            Ringkasan performa kunjungan, keterlibatan belajar member, dan
            halaman yang paling sering diakses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Period selector */}
          <div
            role="group"
            aria-label="Pilih rentang waktu analisis"
            className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
          >
            {RANGE_OPTIONS.map((option) => {
              const active = rangeKey === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRangeKey(option.key)}
                  className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition ${
                    active
                      ? "bg-[#260047] text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-50 hover:text-[#241638]"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          {/* Toggle exclude admin */}
          <button
            type="button"
            aria-pressed={hideAdminActivity}
            onClick={() => setHideAdminActivity((prev) => !prev)}
            title="Sembunyikan kunjungan ke halaman /admin agar analisis fokus pada aktivitas member"
            className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-[11px] font-semibold transition ${
              hideAdminActivity
                ? "border-violet-200 bg-violet-50 text-violet-900"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Filter size={13} />
            <span>
              {hideAdminActivity ? "Fokus member" : "Termasuk admin"}
            </span>
            {hideAdminActivity && adminActivityCount > 0 && (
              <span className="rounded-full bg-violet-200/70 px-1.5 py-0.5 text-[9px] font-bold text-violet-900">
                -{adminActivityCount}
              </span>
            )}
          </button>

          {/* Refresh */}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Perbarui data"
            aria-label="Perbarui data analisis"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#260047] shadow-sm transition hover:bg-violet-50 disabled:opacity-60"
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-800"
        >
          Data aktivitas belum dapat dimuat: {error}. Pastikan tabel aktivitas
          sudah tersedia.
        </div>
      )}

      {/* KPI SUMMARY CARDS */}
      <section
        aria-label="Ringkasan performa platform"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        {[
          {
            label: "Pengguna aktif",
            value: metrics.activeUsersCount.toLocaleString("id-ID"),
            note: `${metrics.learningUsersCount} aktif belajar (${metrics.learningRate}%) · ${selectedRange.shortLabel}`,
            icon: Users,
            iconClass: "bg-violet-50 text-violet-700",
            accent: "border-t-violet-500",
          },
          {
            label: "Aktivitas belajar",
            value: metrics.totalLearning.toLocaleString("id-ID"),
            note: `${metrics.lessonOpen} materi · ${metrics.taskOpen} tugas · ${metrics.lessonComplete} selesai`,
            icon: BookOpenCheck,
            iconClass: "bg-emerald-50 text-emerald-700",
            accent: "border-t-emerald-500",
          },
          {
            label: "Kunjungan halaman",
            value: metrics.pageViews.toLocaleString("id-ID"),
            note: `Total halaman dibuka · ${selectedRange.shortLabel}`,
            icon: Eye,
            iconClass: "bg-indigo-50 text-indigo-700",
            accent: "border-t-indigo-500",
          },
          {
            label: "Rata-rata aktivitas",
            value: `${metrics.avgPerUser}x`,
            note: `Per pengguna aktif (dari ${metrics.totalEvents.toLocaleString("id-ID")} total interaksi)`,
            icon: Activity,
            iconClass: "bg-amber-50 text-amber-700",
            accent: "border-t-amber-500",
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <article
              key={item.label}
              className={`min-w-0 rounded-2xl border border-slate-100 border-t-[3px] ${item.accent} bg-white p-4 shadow-[0_8px_28px_rgba(29,20,54,0.045)] sm:p-5`}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] font-semibold text-slate-500">
                  {item.label}
                </p>
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.iconClass}`}
                >
                  <Icon size={17} />
                </span>
              </div>
              <p className="mt-3 text-2xl font-extrabold tracking-tight tabular-nums text-[#241638] sm:text-3xl">
                {item.value}
              </p>
              <p className="mt-1.5 text-[10px] leading-4 text-slate-400">
                {item.note}
              </p>
            </article>
          );
        })}
      </section>

      {/* TREND CHART */}
      <section className="overflow-hidden rounded-3xl border border-slate-100 bg-white p-5 shadow-[0_8px_30px_rgba(29,20,54,0.045)] sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 size={16} className="text-violet-700" />
              <h3 className="text-sm font-bold text-[#241638] sm:text-base">
                Tren aktivitas platform
              </h3>
            </div>
            <p className="mt-1 text-[11px] leading-5 text-slate-500">
              Perbandingan aktivitas belajar (materi & tugas) dengan kunjungan
              halaman selama {selectedRange.shortLabel}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10px] font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
              Aktivitas belajar ({metrics.totalLearning})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-violet-500" />
              Kunjungan halaman ({metrics.totalEvents - metrics.totalLearning})
            </span>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto pb-1">
          <div
            className="grid min-w-[460px] items-end gap-2 sm:min-w-0 sm:gap-3"
            style={{
              gridTemplateColumns: `repeat(${trendBuckets.length}, minmax(0, 1fr))`,
            }}
          >
            {trendBuckets.map((bucket) => {
              const totalHeight =
                bucket.total > 0
                  ? Math.max(8, (bucket.total / maxTrendBucket) * 100)
                  : 3;
              const learningPct =
                bucket.total > 0 ? (bucket.learning / bucket.total) * 100 : 0;
              const browsingPct =
                bucket.total > 0 ? (bucket.browsing / bucket.total) * 100 : 0;

              return (
                <div
                  key={bucket.key}
                  className="flex min-w-0 flex-col items-center gap-2"
                >
                  <span className="text-[10px] font-semibold tabular-nums text-slate-500">
                    {bucket.total > 0 ? bucket.total : "—"}
                  </span>

                  <div
                    className="flex h-36 w-full items-end overflow-hidden rounded-xl bg-slate-50 p-1.5 sm:h-40"
                    title={`${bucket.rangeHint} · Belajar: ${bucket.learning} · Kunjungan: ${bucket.browsing}`}
                  >
                    {bucket.total > 0 ? (
                      <div
                        className="flex w-full flex-col overflow-hidden rounded-lg transition-all duration-500"
                        style={{ height: `${totalHeight}%` }}
                      >
                        <div
                          className="w-full bg-violet-500 transition-all duration-500"
                          style={{ height: `${browsingPct}%` }}
                        />
                        <div
                          className="w-full bg-emerald-500 transition-all duration-500"
                          style={{ height: `${learningPct}%` }}
                        />
                      </div>
                    ) : (
                      <div className="h-1 w-full rounded-full bg-slate-200/70" />
                    )}
                  </div>

                  <span className="max-w-full truncate text-[10px] font-bold text-slate-500">
                    {bucket.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {scopedLogs.length === 0 && (
          <p className="mt-4 rounded-xl bg-slate-50 px-3 py-3 text-center text-[11px] text-slate-400">
            Belum ada aktivitas yang tercatat pada rentang{" "}
            {selectedRange.shortLabel}.
          </p>
        )}
      </section>

      {/* 2-COLUMN ANALYTICS: TOP PAGES + ACTIVITY COMPOSITION */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Top Pages */}
        <section className="rounded-3xl border border-slate-100 bg-white p-5 shadow-[0_8px_30px_rgba(29,20,54,0.045)] sm:p-6 lg:col-span-7">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Globe size={16} className="text-violet-700" />
                <h3 className="text-sm font-bold text-[#241638]">
                  Halaman paling sering diakses
                </h3>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Menunjukkan kelas atau menu yang paling menarik perhatian
                pengguna.
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-500">
              Top {topPages.length}
            </span>
          </div>

          {topPages.length === 0 ? (
            <div className="mt-6 rounded-2xl bg-slate-50 px-4 py-10 text-center text-xs text-slate-400">
              Belum ada data kunjungan halaman pada periode ini.
            </div>
          ) : (
            <div className="mt-5 space-y-3.5">
              {topPages.map((pageItem, index) => {
                const widthPct = Math.max(
                  6,
                  Math.round((pageItem.count / maxPageCount) * 100),
                );
                return (
                  <div key={pageItem.path} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-[10px] font-bold text-violet-700">
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-800">
                            {pageItem.label}
                          </p>
                          <p className="truncate text-[10px] text-slate-400">
                            {pageItem.path}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-xs font-bold tabular-nums text-[#241638]">
                          {pageItem.count.toLocaleString("id-ID")}x
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {pageItem.users.size} pengguna
                        </p>
                      </div>
                    </div>

                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#260047] to-violet-500 transition-all duration-500"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Activity Composition */}
        <section className="flex flex-col justify-between rounded-3xl border border-slate-100 bg-white p-5 shadow-[0_8px_30px_rgba(29,20,54,0.045)] sm:p-6 lg:col-span-5">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-violet-700" />
              <h3 className="text-sm font-bold text-[#241638]">
                Komposisi aktivitas
              </h3>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Proporsi jenis interaksi yang dilakukan pengguna selama{" "}
              {selectedRange.shortLabel}.
            </p>

            <div className="mt-5 space-y-3.5">
              {activityBreakdown.map((item) => {
                const Icon = item.icon;
                const pct =
                  metrics.totalEvents > 0
                    ? Math.round((item.count / metrics.totalEvents) * 100)
                    : 0;
                return (
                  <div key={item.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold text-slate-700">
                        <Icon size={14} className="text-slate-400" />
                        {item.label}
                      </span>
                      <span className="font-bold tabular-nums text-slate-800">
                        {item.count.toLocaleString("id-ID")}{" "}
                        <span className="font-normal text-slate-400">
                          ({pct}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${item.color} transition-all duration-500`}
                        style={{
                          width: `${Math.max(item.count > 0 ? 4 : 0, pct)}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-violet-100 bg-violet-50/70 p-3.5">
            <p className="text-[11px] font-bold text-violet-950">
              Ringkasan cepat
            </p>
            <p className="mt-1 text-[11px] leading-5 text-violet-900/80">
              {metrics.activeUsersCount === 0
                ? `Belum ada aktivitas tercatat dalam ${selectedRange.shortLabel}.`
                : `${metrics.learningRate}% dari pengguna aktif terlibat langsung dalam aktivitas belajar, dengan rata-rata ${metrics.avgPerUser} interaksi per pengguna.`}
            </p>
          </div>
        </section>
      </div>

      {/* ACTIVE MEMBERS TABLE */}
      <section className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-[0_8px_30px_rgba(29,20,54,0.045)]">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-sm font-bold text-[#241638]">
              Pengguna paling aktif ({selectedRange.shortLabel})
            </h3>
            <p className="mt-1 text-[11px] text-slate-500">
              Diurutkan berdasarkan keaktifan belajar dan total interaksi yang
              tercatat.
            </p>
          </div>

          <Link
            href="/admin/log-aktivitas"
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-[11px] font-bold text-violet-900 transition hover:bg-violet-100"
          >
            Lihat detail di Log Aktivitas
            <ArrowRight size={13} />
          </Link>
        </div>

        {activeUsersSummary.length === 0 ? (
          <p className="px-5 py-12 text-center text-xs text-slate-400">
            Belum ada pengguna yang aktif dalam {selectedRange.shortLabel}.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {activeUsersSummary.slice(0, 12).map((user) => (
              <div
                key={user.userId}
                className="flex flex-col justify-between gap-3 px-5 py-4 transition hover:bg-violet-50/30 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-xs font-bold text-violet-800">
                    {getInitial(user.name)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#241638]">
                      {user.name}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      {user.phone}
                    </p>
                    <p className="mt-1 truncate text-[10px] font-medium text-slate-500">
                      Terakhir di: {formatReadablePath(user.lastPath)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pl-12 sm:justify-end sm:pl-0">
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">
                    <BookOpenCheck size={12} />
                    {user.learningCount} belajar
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
                    <Eye size={12} />
                    {user.pageViewCount} kunjungan
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 sm:ml-2">
                    <Clock3 size={11} />
                    {formatTime(user.lastActiveAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
