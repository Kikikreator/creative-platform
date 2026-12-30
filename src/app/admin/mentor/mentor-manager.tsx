"use client";

import { useConfirmDialog } from "@/components/ui/confirm-dialog-provider";
import { useCallback, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  RefreshCw,
  Search,
  UserRound,
  UserX,
} from "lucide-react";

export type MentorAccount = {
  id: string;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  created_at: string;
  roles: string[];
  assignedCourses: string[];
  assignedCourseIds: string[];
  revenueAgreedCourseIds: string[];
};

export type MentorCourseOption = {
  id: string;
  title: string;
  slug: string;
  status: string;
};

type Props = {
  initialAccounts: MentorAccount[];
  courses: MentorCourseOption[];
  initialError: string | null;
};

type FilterType = "all" | "assigned" | "unassigned";

function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "U"
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function roleLabel(role: string) {
  if (role === "admin") return "Administrator";
  if (role === "instructor") return "Mentor";
  if (role === "member") return "Member";
  return role;
}

export default function MentorManager({
  initialAccounts,
  courses,
  initialError,
}: Props) {
  const confirmDialog = useConfirmDialog();
  const supabase = useMemo(() => createClient(), []);
  const [accounts, setAccounts] = useState(initialAccounts);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterType>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(initialError ?? "");
  const [success, setSuccess] = useState("");
  const [setupAccount, setSetupAccount] = useState<MentorAccount | null>(null);
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [selectedAgreedCourseIds, setSelectedAgreedCourseIds] = useState<string[]>([]);
  const [savingSetup, setSavingSetup] = useState(false);

  const filteredAccounts = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return accounts.filter((account) => {
      const hasAssignment = account.assignedCourses.length > 0;

      const matchesFilter =
        filter === "all" ||
        (filter === "assigned" && hasAssignment) ||
        (filter === "unassigned" && !hasAssignment);

      const matchesSearch =
        !keyword ||
        account.full_name.toLowerCase().includes(keyword) ||
        account.id.toLowerCase().includes(keyword) ||
        (account.phone ?? "").toLowerCase().includes(keyword);

      return matchesFilter && matchesSearch;
    });
  }, [accounts, filter, search]);

  const loadData = useCallback(async () => {
    setRefreshing(true);
    setError("");
    setSuccess("");

    try {
      const [
        profilesResult,
        rolesResult,
        assignmentsResult,
        coursesResult,
        agreementsResult,
      ] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, phone, avatar_url, created_at")
          .order("created_at", { ascending: false })
          .limit(1000),

        supabase
          .from("user_roles")
          .select("user_id, role")
          .limit(5000),

        supabase
          .from("course_task_mentors")
          .select("mentor_user_id, course_id")
          .limit(5000),

        supabase
          .from("courses")
          .select("id, title")
          .limit(1000),

        supabase
          .from("course_mentor_revenue_agreements")
          .select("course_id, mentor_user_id, is_active")
          .limit(5000),
      ]);

      const firstError =
        profilesResult.error ??
        rolesResult.error ??
        assignmentsResult.error ??
        coursesResult.error ??
        agreementsResult.error;

      if (firstError) throw firstError;

      const roleMap = new Map<string, string[]>();
      for (const row of rolesResult.data ?? []) {
        const current = roleMap.get(row.user_id) ?? [];
        if (!current.includes(row.role)) current.push(row.role);
        roleMap.set(row.user_id, current);
      }

      const courseMap = new Map<string, string>(
        (coursesResult.data ?? []).map((course) => [
          course.id,
          course.title,
        ] as const)
      );

      const assignmentsMap = new Map<string, string[]>();
      const assignmentIdsMap = new Map<string, string[]>();
      for (const row of assignmentsResult.data ?? []) {
        const title = courseMap.get(row.course_id);
        if (!title) continue;
        const current = assignmentsMap.get(row.mentor_user_id) ?? [];
        if (!current.includes(title)) current.push(title);
        assignmentsMap.set(row.mentor_user_id, current);
        const currentIds = assignmentIdsMap.get(row.mentor_user_id) ?? [];
        if (!currentIds.includes(row.course_id)) currentIds.push(row.course_id);
        assignmentIdsMap.set(row.mentor_user_id, currentIds);
      }

      const revenueAgreementMap = new Map<string, string[]>();
      for (const row of agreementsResult.data ?? []) {
        if (!row.is_active) continue;
        const current = revenueAgreementMap.get(row.mentor_user_id) ?? [];
        if (!current.includes(row.course_id)) current.push(row.course_id);
        revenueAgreementMap.set(row.mentor_user_id, current);
      }

      setAccounts(
        (profilesResult.data ?? [])
          .filter((profile) =>
            (roleMap.get(profile.id) ?? []).includes("instructor")
          )
          .map((profile) => ({
            ...profile,
            roles: roleMap.get(profile.id) ?? [],
            assignedCourses: assignmentsMap.get(profile.id) ?? [],
            assignedCourseIds: assignmentIdsMap.get(profile.id) ?? [],
            revenueAgreedCourseIds: revenueAgreementMap.get(profile.id) ?? [],
          }))
      );
    } catch (err) {
      setError(
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Gagal memuat data mentor."
      );
    } finally {
      setRefreshing(false);
    }
  }, [supabase]);

  function openCourseSetup(account: MentorAccount) {
    setSetupAccount(account);
    setSelectedCourseIds([...account.assignedCourseIds]);
    setSelectedAgreedCourseIds([...account.revenueAgreedCourseIds]);
    setError("");
    setSuccess("");
  }

  function toggleCourse(courseId: string) {
    const isAssigned = selectedCourseIds.includes(courseId);
    setSelectedCourseIds((current) => isAssigned
      ? current.filter((id) => id !== courseId)
      : [...current, courseId]);
    if (isAssigned) {
      setSelectedAgreedCourseIds((agreed) => agreed.filter((id) => id !== courseId));
    }
  }

  function toggleRevenueAgreement(courseId: string) {
    setSelectedAgreedCourseIds((current) => current.includes(courseId)
      ? current.filter((id) => id !== courseId)
      : [...current, courseId]);
  }

  async function saveCourseSetup() {
    if (!setupAccount) return;
    setSavingSetup(true);
    setError("");
    setSuccess("");
    try {
      const { error: rpcError } = await supabase.rpc("admin_save_mentor_course_setup", {
        p_mentor_user_id: setupAccount.id,
        p_course_ids: selectedCourseIds,
        p_agreed_course_ids: selectedAgreedCourseIds.filter((id) => selectedCourseIds.includes(id)),
      });
      if (rpcError) throw rpcError;
      const savedName = setupAccount.full_name;
      setSetupAccount(null);
      await loadData();
      setSuccess(`Penugasan kelas dan kesepakatan bagi hasil untuk ${savedName} berhasil diperbarui.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan penugasan dan kesepakatan Mentor.");
    } finally {
      setSavingSetup(false);
    }
  }

  async function deactivateMentor(account: MentorAccount) {
    if (account.assignedCourses.length > 0) {
      setError(
        `Role Mentor ${account.full_name} belum dapat dicabut karena masih ditugaskan pada: ${account.assignedCourses.join(", ")}. Lepaskan penugasan kelas terlebih dahulu melalui Manajemen Mentor.`
      );
      return;
    }

    const confirmed = await confirmDialog({
      title: "Cabut role Mentor?",
      message: `Cabut role Mentor dari "${account.full_name}"? Role lain seperti Member tidak akan dihapus.`,
      confirmLabel: "Cabut role",
      variant: "danger",
    });

    if (!confirmed) return;

    setBusyId(account.id);
    setError("");
    setSuccess("");

    try {
      const { error: deleteError } = await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", account.id)
        .eq("role", "instructor");

      if (deleteError) throw deleteError;

      await loadData();
      setSuccess(
        `Role Mentor berhasil dicabut dari ${account.full_name}. Role lainnya tetap dipertahankan.`
      );
    } catch (err) {
      setError(
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Gagal mencabut role Mentor."
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4 text-[#1B1730]">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl bg-rose-50 p-4 text-sm font-normal text-rose-700"
        >
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl bg-emerald-50 p-4 text-sm font-medium text-emerald-700"
        >
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-[#EFEBF5] bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-[#F0ECF6] p-4 sm:p-6 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#260047]">
              <GraduationCap size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-[#211A37]">Mentor Terdaftar</h3>
              <p className="mt-1 text-xs font-normal leading-5 text-[#746B86]">
                Hanya akun dengan role Mentor aktif.
              </p>
            </div>
          </div>

          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_44px] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_190px_40px] xl:w-[540px] xl:shrink-0">
            <div className="relative col-span-2 min-w-0 sm:col-span-1">
              <Search
                aria-hidden="true"
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-[#9A929F]"
              />
              <input
                type="search"
                aria-label="Cari nama, ID, atau nomor telepon mentor"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama atau ID mentor"
                className="h-10 w-full min-w-0 rounded-lg border border-[#E9E4EB] bg-white pl-10 pr-3 text-sm font-normal outline-none focus:ring-2 focus:ring-violet-600/20"
                style={{ paddingLeft: 40 }}
              />
            </div>
            <select
              aria-label="Filter penugasan mentor"
              value={filter}
              onChange={(event) => setFilter(event.target.value as FilterType)}
              className="h-10 w-full min-w-0 rounded-lg border border-[#E9E4EB] bg-white px-3 text-sm font-normal text-[#211A37] outline-none"
            >
              <option value="all">Semua Mentor</option>
              <option value="assigned">Sudah Ditugaskan</option>
              <option value="unassigned">Belum Ditugaskan</option>
            </select>
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={refreshing}
              title="Perbarui data"
              aria-label="Perbarui data mentor"
              className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-[#E9E4EB] bg-white text-[#260047] transition hover:bg-[#F7F3FA] disabled:opacity-60"
            >
              <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        <div className="divide-y divide-[#F0ECF6]">
          {filteredAccounts.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <UserRound className="mx-auto text-slate-300" size={32} />
              <p className="mt-3 text-sm font-semibold text-slate-700">
                {accounts.length === 0
                  ? "Belum ada mentor yang menerima undangan"
                  : "Tidak ada mentor yang cocok"}
              </p>
              <p className="mt-1 text-xs font-normal leading-5 text-[#746B86]">
                {accounts.length === 0
                  ? "Akun akan muncul setelah calon mentor menyelesaikan proses undangan."
                  : "Coba ubah kata kunci atau filter pencarian."}
              </p>
            </div>
          ) : (
            filteredAccounts.map((account) => {
              const isBusy = busyId === account.id;

              return (
                <article
                  key={account.id}
                  className="flex flex-col gap-4 p-4 transition hover:bg-[#FAF9FC] sm:px-6 sm:py-5 xl:flex-row xl:items-center xl:justify-between"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    {account.avatar_url ? (
                      <img
                        src={account.avatar_url}
                        alt=""
                        className="h-11 w-11 shrink-0 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-sm font-semibold text-[#260047]">
                        {initials(account.full_name)}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="min-w-0 break-words text-sm font-semibold text-[#211A37]">
                          {account.full_name || "Pengguna tanpa nama"}
                        </h4>
                        {account.roles
                          .filter((role) => role === "admin" || role === "instructor")
                          .map((role) => (
                          <span
                            key={role}
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              role === "admin"
                                ? "bg-violet-50 text-violet-700"
                                : role === "instructor"
                                  ? "bg-indigo-50 text-indigo-700"
                                  : "bg-violet-50 text-violet-700"
                            }`}
                          >
                            {roleLabel(role)}
                          </span>
                        ))}
                        {account.roles.length === 0 && (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-normal text-slate-500">
                            Belum memiliki role
                          </span>
                        )}
                      </div>

                      <p className="mt-1 break-words text-xs font-normal leading-5 text-[#746B86]">
                        ID: <span className="break-all">{account.id}</span>
                        {account.phone ? ` · ${account.phone}` : ""}
                      </p>
                      <p className="mt-1 break-words text-xs font-normal leading-5 text-[#746B86]">
                        Bergabung {formatDate(account.created_at)}
                      </p>

                      {account.assignedCourses.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {account.assignedCourses.map((course, index) => {
                            const courseId = account.assignedCourseIds[index];
                            const hasAgreement = Boolean(courseId && account.revenueAgreedCourseIds.includes(courseId));
                            return (
                              <span key={courseId || course} className={`rounded-lg px-2.5 py-1 text-xs font-medium ${hasAgreement ? "bg-emerald-50 text-emerald-800" : "bg-violet-50 text-violet-700"}`}>
                                {course} · {hasAgreement ? "80:20 aktif" : "Belum disepakati"}
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="mt-2 text-xs font-normal text-amber-700">
                          Belum ditugaskan ke kelas.
                        </p>
                      )}

                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2 xl:justify-end">
                    <button
                      type="button"
                      onClick={() => openCourseSetup(account)}
                      disabled={isBusy}
                      aria-label="Atur Kelas & Bagi Hasil"
                      style={{ height: 36, minHeight: 36, paddingInline: 12, fontSize: 12, fontWeight: 500, lineHeight: 1.25, borderRadius: 8 }}
                      className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D9D0E4] px-3 text-xs font-medium text-[#260047] transition hover:bg-[#F7F3FA] disabled:opacity-50"
                    >
                      <BookOpen size={13} />
                      Atur Kelas & Bagi Hasil
                    </button>
                    <button
                      type="button"
                      onClick={() => void deactivateMentor(account)}
                      disabled={isBusy}
                      aria-label="Cabut Role Mentor"
                      style={{ height: 36, minHeight: 36, paddingInline: 12, fontSize: 12, fontWeight: 500, lineHeight: 1.25, borderRadius: 8 }}
                      className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-200 px-3 text-xs font-medium text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
                    >
                      {isBusy ? (
                        <RefreshCw size={13} className="animate-spin" />
                      ) : (
                        <UserX size={13} />
                      )}
                      Cabut Role Mentor
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-[#F0ECF6] bg-white px-4 py-3 text-xs font-normal leading-5 text-[#746B86] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>Menampilkan {filteredAccounts.length} dari {accounts.length} mentor.</span>
          <span>Member biasa dikelola melalui menu Pengguna & Akses.</span>
        </div>
      </section>

      {setupAccount && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3 backdrop-blur-sm sm:p-5">
          <section className="my-4 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 p-4 sm:p-6">
              <div>
                <h3 className="text-base font-semibold text-[#211A37]">Kelas & Bagi Hasil</h3>
                <p className="mt-1 text-xs font-normal leading-5 text-[#746B86]">{setupAccount.full_name}</p>
              </div>
              <button type="button" onClick={() => setSetupAccount(null)} disabled={savingSetup} aria-label="Tutup" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-[#746B86] hover:bg-slate-50">×</button>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              <div className="rounded-xl bg-[#F7F3FA] p-3.5 text-xs font-normal leading-5 text-[#4B3C5D]">Pilih kelas yang menjadi tanggung jawab Mentor. Satu kelas hanya memiliki satu Mentor penerima bagi hasil aktif: Mentor tersebut menerima 80% dan platform 20%. Mentor lain tetap dapat ditugaskan, tetapi tidak menerima bagi hasil tanpa kesepakatan aktif.</div>
              {courses.length === 0 ? <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">Belum ada kelas yang tersedia.</p> : courses.map((course) => {
                const assigned = selectedCourseIds.includes(course.id);
                const agreed = selectedAgreedCourseIds.includes(course.id);
                return (
                  <div key={course.id} className="rounded-xl border border-slate-200 p-4">
                    <label className="flex cursor-pointer items-start gap-3">
                      <input type="checkbox" checked={assigned} onChange={() => toggleCourse(course.id)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#260047] focus:ring-[#260047]" />
                      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800">{course.title}</span><span className="mt-1 block text-xs font-normal text-[#746B86]">{course.status === "published" ? "Kelas dipublikasikan" : "Kelas belum dipublikasikan"}</span></span>
                    </label>
                    {assigned && (
                      <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl bg-emerald-50 p-3">
                        <input type="checkbox" checked={agreed} onChange={() => toggleRevenueAgreement(course.id)} className="mt-0.5 h-4 w-4 rounded border-emerald-300 text-emerald-700 focus:ring-emerald-600" />
                        <span><span className="block text-xs font-semibold text-emerald-900">Aktifkan kesepakatan bagi hasil 80:20</span><span className="mt-1 block text-xs font-normal leading-5 text-emerald-800">Mentor memperoleh 80% dari transaksi peserta yang sudah membayar dan memiliki akses aktif.</span></span>
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50 p-4 sm:flex-row sm:justify-end sm:px-6">
              <button type="button" onClick={() => setSetupAccount(null)} disabled={savingSetup} className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[13px] font-semibold text-slate-600">Batal</button>
              <button type="button" onClick={() => void saveCourseSetup()} disabled={savingSetup} className="h-10 rounded-lg bg-[#260047] px-4 text-[13px] font-semibold text-white hover:bg-[#09483F] disabled:opacity-50">{savingSetup ? "Menyimpan..." : "Simpan Penugasan & Kesepakatan"}</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
