
"use client";

import { useConfirmDialog } from "@/components/ui/confirm-dialog-provider";
import { useCallback, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  Users,
  BookOpen,
  Search,
  RefreshCw,
  UserRound,
  Phone,
  Plus,
  X,
  CheckCircle2,
  LockKeyhole,
  GraduationCap,
  Ban,
  Eye,
  MapPin,
  Target,
  Megaphone,
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

// ======================================================
// TYPES
// ======================================================

export type MemberRow = {
  id: string;
  full_name: string;
  phone: string | null;
  whatsapp_number: string | null;
  address: string | null;
  province: string | null;
  regency_city: string | null;
  district: string | null;
  acquisition_source: string | null;
  registration_reason: string | null;
  avatar_url: string | null;
  created_at: string;
  role: string;
  roles: string[];
};

export type AlumniRegionRow = {
  id: string;
  full_name: string;
  email: string | null;
  claimed_by: string | null;
  whatsapp_number: string | null;
  registration_reason: string | null;
  status: string | null;
  address: string | null;
  province: string | null;
  regency_city: string | null;
  district: string | null;
  created_at: string;
};

export type EnrollmentRow = {
  id: string;
  user_id: string;
  course_id: string;
  status: string;
  source: string;
  granted_at: string;
  revoked_at: string | null;
  created_at: string;
};

export type CourseOption = {
  id: string;
  title: string;
  slug: string;
  status: string;
  price: number | string;
};

type Props = {
  initialMembers: MemberRow[];
  initialAlumniRequests: AlumniRegionRow[];
  initialEnrollments: EnrollmentRow[];
  courses: CourseOption[];
  initialError: string | null;
};

type FilterType = "all" | "active" | "none" | "inactive";


const SURFACE_SHADOW =
  "0 8px 32px rgba(15, 45, 40, 0.055)";


// ======================================================
// HELPERS
// ======================================================

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function initials(name: string) {
  return (
    (name || "Member")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "M"
  );
}

function formatPrice(value: number | string) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

type BreakdownItem = {
  label: string;
  count: number;
};

function normalizeSurveyLabel(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

type RegionFields = {
  full_name?: string | null;
  email?: string | null;
  address?: string | null;
  province?: string | null;
  regency_city?: string | null;
  district?: string | null;
};

function toTitleCase(value: string) {
  return normalizeSurveyLabel(value)
    .toLocaleLowerCase("id-ID")
    .replace(/(^|\s)[\p{L}]/gu, (match) => match.toLocaleUpperCase("id-ID"));
}

const PROVINCE_ALIASES: Record<string, string> = {
  aceh: "Aceh",
  "sumatera utara": "Sumatera Utara",
  sumut: "Sumatera Utara",
  "sumatera barat": "Sumatera Barat",
  sumbar: "Sumatera Barat",
  riau: "Riau",
  "kepulauan riau": "Kepulauan Riau",
  kepri: "Kepulauan Riau",
  jambi: "Jambi",
  "sumatera selatan": "Sumatera Selatan",
  sumsel: "Sumatera Selatan",
  bengkulu: "Bengkulu",
  lampung: "Lampung",
  "kepulauan bangka belitung": "Kepulauan Bangka Belitung",
  "bangka belitung": "Kepulauan Bangka Belitung",
  banten: "Banten",
  "dki jakarta": "DKI Jakarta",
  jakarta: "DKI Jakarta",
  "jawa barat": "Jawa Barat",
  jabar: "Jawa Barat",
  "jawa tengah": "Jawa Tengah",
  jateng: "Jawa Tengah",
  "di yogyakarta": "DI Yogyakarta",
  yogyakarta: "DI Yogyakarta",
  "jawa timur": "Jawa Timur",
  jatim: "Jawa Timur",
  bali: "Bali",
  "nusa tenggara barat": "Nusa Tenggara Barat",
  ntb: "Nusa Tenggara Barat",
  "nusa tenggara timur": "Nusa Tenggara Timur",
  ntt: "Nusa Tenggara Timur",
  "kalimantan barat": "Kalimantan Barat",
  kalbar: "Kalimantan Barat",
  "kalimantan tengah": "Kalimantan Tengah",
  kalteng: "Kalimantan Tengah",
  "kalimantan selatan": "Kalimantan Selatan",
  kalsel: "Kalimantan Selatan",
  "kalimantan timur": "Kalimantan Timur",
  kaltim: "Kalimantan Timur",
  "kalimantan utara": "Kalimantan Utara",
  kalut: "Kalimantan Utara",
  "sulawesi utara": "Sulawesi Utara",
  sulut: "Sulawesi Utara",
  "sulawesi tengah": "Sulawesi Tengah",
  sulteng: "Sulawesi Tengah",
  "sulawesi selatan": "Sulawesi Selatan",
  sulsel: "Sulawesi Selatan",
  "sulawesi tenggara": "Sulawesi Tenggara",
  sultra: "Sulawesi Tenggara",
  gorontalo: "Gorontalo",
  "sulawesi barat": "Sulawesi Barat",
  sulbar: "Sulawesi Barat",
  maluku: "Maluku",
  "maluku utara": "Maluku Utara",
  papua: "Papua",
  "papua barat": "Papua Barat",
  "papua selatan": "Papua Selatan",
  "papua tengah": "Papua Tengah",
  "papua pegunungan": "Papua Pegunungan",
  "papua barat daya": "Papua Barat Daya",
};

const LEGACY_REGION_ALIASES: Record<string, string> = {
  bandung: "Kota Bandung",
  padang: "Kota Padang",
  solo: "Kota Surakarta",
  surakarta: "Kota Surakarta",
  sumenep: "Kabupaten Sumenep",
  "kotawaringin timur": "Kabupaten Kotawaringin Timur",
};

const REGION_PROVINCES: Record<string, string> = {
  "kota bandung": "Jawa Barat",
  "kota padang": "Sumatera Barat",
  "kota surakarta": "Jawa Tengah",
  "kabupaten sumenep": "Jawa Timur",
  "kabupaten kotawaringin timur": "Kalimantan Tengah",
};

function normalizeProvinceLabel(value: string | null | undefined) {
  if (!value?.trim()) return null;
  const cleaned = normalizeSurveyLabel(value);
  return PROVINCE_ALIASES[cleaned.toLocaleLowerCase("id-ID")] ?? toTitleCase(cleaned);
}

function normalizeRegionLabel(value: string | null | undefined) {
  if (!value?.trim()) return null;
  const cleaned = normalizeSurveyLabel(value);
  const key = cleaned.toLocaleLowerCase("id-ID");
  const legacy = LEGACY_REGION_ALIASES[key];
  if (legacy) return legacy;

  const match = cleaned.match(/^(kabupaten|kab\.?|kota)\s+(.+)$/i);
  if (match) {
    const prefix = match[1].toLocaleLowerCase("id-ID").startsWith("kab")
      ? "Kabupaten"
      : "Kota";
    return `${prefix} ${toTitleCase(match[2])}`;
  }

  return toTitleCase(cleaned);
}

function getRegionLabel(source: RegionFields) {
  // Data pendaftaran baru: gunakan kolom kabupaten/kota yang terstandar.
  const structuredRegion = normalizeRegionLabel(source.regency_city);
  if (structuredRegion) return structuredRegion;

  if (!source.address?.trim()) return null;

  const parts = source.address
    .split(",")
    .map((part) => normalizeSurveyLabel(part))
    .filter(Boolean);

  // Data lama yang masih menyimpan nama kabupaten/kota di dalam alamat.
  const explicitRegion = parts.find((part) => /^(kabupaten|kab\.?|kota)\b/i.test(part));
  if (explicitRegion) return normalizeRegionLabel(explicitRegion);

  const nonProvinceParts = parts.filter(
    (part) => !PROVINCE_ALIASES[part.toLocaleLowerCase("id-ID")]
  );
  const candidate = nonProvinceParts[0] ?? parts[0];
  if (!candidate || candidate.length > 70) return null;

  return normalizeRegionLabel(candidate);
}

function getProvinceLabel(source: RegionFields) {
  const structuredProvince = normalizeProvinceLabel(source.province);
  if (structuredProvince) return structuredProvince;

  if (source.address?.trim()) {
    const parts = source.address
      .split(",")
      .map((part) => normalizeSurveyLabel(part))
      .filter(Boolean);

    for (let index = parts.length - 1; index >= 0; index -= 1) {
      const province = normalizeProvinceLabel(parts[index]);
      if (province && PROVINCE_ALIASES[parts[index].toLocaleLowerCase("id-ID")]) {
        return province;
      }
    }
  }

  const region = getRegionLabel(source);
  if (region) return REGION_PROVINCES[region.toLocaleLowerCase("id-ID")] ?? null;
  return null;
}

function buildBreakdown(values: Array<string | null | undefined>): BreakdownItem[] {
  const counts = new Map<string, BreakdownItem>();

  for (const rawValue of values) {
    if (!rawValue?.trim()) continue;
    const label = normalizeSurveyLabel(rawValue);
    const key = label.toLocaleLowerCase("id-ID");
    const current = counts.get(key);
    if (current) current.count += 1;
    else counts.set(key, { label, count: 1 });
  }

  return Array.from(counts.values()).sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label, "id-ID")
  );
}

function isMentorAccount(member: MemberRow) {
  return member.role === "instructor" || member.roles.includes("instructor");
}

function isParticipant(member: MemberRow) {
  return member.role === "member" && !member.roles.includes("admin") && !isMentorAccount(member);
}

function normalizedPhone(value: string | null | undefined) {
  const digits = (value ?? "").replace(/\D/g, "").replace(/^62/, "0");
  return digits.length >= 8 ? digits : "";
}

function isEligibleAlumni(request: AlumniRegionRow) {
  return !["rejected", "ditolak", "cancelled", "canceled", "dibatalkan"].includes(
    (request.status ?? "").trim().toLowerCase()
  );
}

// Identitas tidak ditebak dari nama atau jawaban "Lainnya" saja.
function linkAlumniRequests(profiles: MemberRow[], requests: AlumniRegionRow[]) {
  const links = new Map<string, string>();
  const profileIds = new Set(profiles.map((member) => member.id));
  for (const request of requests.filter(isEligibleAlumni)) {
    if (request.claimed_by) {
      if (profileIds.has(request.claimed_by)) links.set(request.id, request.claimed_by);
      continue;
    }
    if (!["approved", "claimed"].includes((request.status ?? "").toLowerCase())) continue;
    const phone = normalizedPhone(request.whatsapp_number);
    const name = normalizeSurveyLabel(request.full_name ?? "").toLowerCase();
    if (!phone || !name) continue;
    const candidates = profiles.filter((member) =>
      normalizeSurveyLabel(member.full_name ?? "").toLowerCase() === name &&
      [member.whatsapp_number, member.phone].some((number) => normalizedPhone(number) === phone)
    );
    if (candidates.length === 1) links.set(request.id, candidates[0].id);
  }
  return links;
}

function sourceLabel(member: MemberRow, alumniIds: Set<string>) {
  const source = normalizeSurveyLabel(member.acquisition_source ?? "");
  if ((!source || source.toLowerCase() === "lainnya") && alumniIds.has(member.id)) return "Alumni";
  if (source.toLowerCase() === "tiktok") return "TikTok";
  if (source.toLowerCase() === "instagram") return "Instagram";
  if (source.toLowerCase() === "alumni") return "Alumni";
  if (source.toLowerCase() === "lainnya") return "Lainnya";
  return source || null;
}

function purposeLabel(member: MemberRow, alumniIds: Set<string>, linkedRequests: AlumniRegionRow[]) {
  const reason = normalizeSurveyLabel(member.registration_reason ?? "");
  if (alumniIds.has(member.id) && (!reason || ["lainnya", "akses alumni"].includes(reason.toLowerCase()))) {
    const supplied = linkedRequests.map((request) => normalizeSurveyLabel(request.registration_reason ?? ""))
      .find((answer) => answer && !["lainnya", "akses alumni"].includes(answer.toLowerCase()));
    return supplied || null;
  }
  return reason || null;
}

function buildProvinceValues(
  profiles: MemberRow[],
  alumniRequests: AlumniRegionRow[],
  links: Map<string, string>
) {
  const participants = profiles.filter(isParticipant);
  const values = participants.map((member) => {
    const linked = alumniRequests.filter((request) => links.get(request.id) === member.id);
    return getProvinceLabel(member) ?? linked.map(getProvinceLabel).find(Boolean) ?? null;
  });
  const unlinked = new Map<string, string | null>();
  for (const request of alumniRequests.filter(isEligibleAlumni)) {
    if (links.has(request.id) || request.claimed_by) continue;
    const email = normalizeSurveyLabel(request.email ?? "").toLowerCase();
    const phone = normalizedPhone(request.whatsapp_number);
    const key = email ? `email:${email}` : phone ? `phone:${phone}` : request.id;
    const province = getProvinceLabel(request);
    if (!unlinked.has(key) || !unlinked.get(key)) unlinked.set(key, province);
  }
  return [...values, ...unlinked.values()];
}

function activeCoursesFor(rows: EnrollmentRow[], userId: string) {
  const unique = new Map<string, EnrollmentRow>();
  for (const row of rows) {
    if (row.user_id === userId && row.status === "active" && !unique.has(row.course_id)) {
      unique.set(row.course_id, row);
    }
  }
  return Array.from(unique.values());
}

function buildParticipantRows(
  members: MemberRow[], enrollments: EnrollmentRow[], courseId: string,
  search: string, filter: FilterType
) {
  const byMember = new Map<string, EnrollmentRow[]>();
  for (const enrollment of enrollments) {
    const existing = byMember.get(enrollment.user_id) ?? [];
    existing.push(enrollment);
    byMember.set(enrollment.user_id, existing);
  }
  const keyword = search.trim().toLowerCase();
  return members.flatMap((member) => {
    // Akun yang sudah terintegrasi sebagai mentor tidak ditampilkan di halaman Pengguna;
    // pengelolaannya cukup di halaman Manajemen Mentor.
    if (isMentorAccount(member)) return [];
    const history = byMember.get(member.id) ?? [];
    // Akun staf tidak tampil, kecuali memang memiliki riwayat sebagai peserta kelas.
    if (!isParticipant(member) && !history.length) return [];
    const scoped = courseId ? history.filter((row) => row.course_id === courseId) : history;
    if (courseId && !scoped.length) return [];
    const active = activeCoursesFor(scoped, member.id);
    const hasInactive = scoped.some((row) => row.status !== "active");
    const status = active.length ? "active" : hasInactive ? "inactive" : "none";
    if (filter !== "all" && status !== filter) return [];
    if (keyword && ![member.full_name, member.phone, member.whatsapp_number, member.id]
      .some((value) => (value ?? "").toLowerCase().includes(keyword))) return [];
    return [{ member, active, status }];
  });
}

function errorMessage(error: unknown, fallback: string) {
  return error && typeof error === "object" && "message" in error && typeof error.message === "string"
    ? error.message : fallback;
}

function AccessStatus({ status }: { status: string }) {
  const active = status === "active";
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium ${active ? "bg-[#E8F5EE] text-[#246A50]" : status === "inactive" ? "bg-[#FFF3E2] text-[#A36A22]" : "bg-[#F3F1F6] text-[#817A97]"}`}>
      {active ? "Aktif" : status === "inactive" ? "Tidak aktif" : "Belum ada akses"}
    </span>
  );
}

function RoleBadges({
  roles,
  compact = false,
}: {
  roles: string[];
  compact?: boolean;
}) {
  const labels: Record<string, { label: string; className: string }> = {
    admin: {
      label: "Administrator",
      className: "bg-[#F0EDFC] text-[#7057B7]",
    },
    instructor: {
      label: "Mentor",
      className: "bg-[#E8EAFE] text-[#5D55A5]",
    },
    member: {
      label: "Member",
      className: "bg-[#F3EEFF] text-[#6D28D9]",
    },
  };

  const visibleRoles = ["admin", "instructor", "member"].filter((role) =>
    roles.includes(role)
  );

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {visibleRoles.map((role) => {
        const item = labels[role];
        return (
          <span
            key={role}
            className={`inline-flex items-center rounded-full px-2.5 py-1 font-semibold ${
              compact ? "text-[10px]" : "text-[11px]"
            } ${item.className}`}
          >
            {item.label}
          </span>
        );
      })}
    </div>
  );
}

// ======================================================
// AVATAR
// ======================================================

function MemberAvatar({
  member,
  size = "md",
}: {
  member: MemberRow;
  size?: "sm" | "md" | "lg";
}) {
  const sizes = {
    sm: "h-10 w-10 rounded-xl text-xs",
    md: "h-12 w-12 rounded-2xl text-sm",
    lg: "h-14 w-14 rounded-2xl text-base",
  };

  const sizeClass = sizes[size];

  if (member.avatar_url) {
    return (
      <img
        src={member.avatar_url}
        alt={member.full_name}
        className={`${sizeClass} shrink-0 object-cover`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center bg-[#F1EBFF] font-bold text-[#6D28D9]`}
    >
      {initials(member.full_name)}
    </div>
  );
}

function InsightBreakdown({
  title, description, icon: Icon, items, population,
}: {
  title: string;
  description: string;
  icon: typeof Users;
  items: BreakdownItem[];
  population: number;
}) {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  const top = items[0];
  const leaders = top ? items.filter((item) => item.count === top.count) : [];
  const percent = (count: number) => total ? Math.round((count / total) * 100) : 0;

  return (
    <section className="min-w-0 rounded-2xl border border-[#EEEAF7] bg-white p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#6D28D9]">
          <Icon size={18} />
        </div>
        <div className="min-w-0">
          <h3 className="text-[14px] font-semibold text-[#211A37]">{title}</h3>
          <p className="mt-1 text-[11px] leading-5 text-[#817A97]">{description}</p>
        </div>
      </div>
      {top ? (
        <>
          <div className="mt-4 rounded-xl bg-[#F8F6FD] p-3 text-[12px] leading-5 text-[#625A76]">
            <p className="font-semibold text-[#5B21B6]">
              {leaders.length > 1 ? "Terbanyak (imbang)" : "Terbanyak"}: {leaders.map((item) => item.label).join(", ")}
            </p>
            <p>{leaders.length > 1 ? "Masing-masing " : ""}{top.count} dari {total} jawaban ({percent(top.count)}%).</p>
          </div>
          <div className="mt-5 space-y-3.5">
            {items.map((item) => (
              <div key={item.label}>
                <div className="mb-1.5 flex items-start justify-between gap-2 text-[11px] leading-4">
                  <span className="min-w-0 break-words font-medium text-[#625A76]">{item.label}</span>
                  <span className="shrink-0 font-semibold tabular-nums text-[#817A97]">{item.count} · {percent(item.count)}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#F0EDF6]" role="img" aria-label={`${item.label}: ${item.count} jawaban, ${percent(item.count)} persen`}>
                  <div className="h-full rounded-full bg-[#8B5CF6]" style={{ width: `${item.count / total * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="mt-4 rounded-xl bg-[#F8F6FD] p-4 text-center text-[12px] text-[#817A97]">Belum ada jawaban yang dapat diringkas.</div>
      )}
      <p className="mt-5 border-t border-[#F1EEF6] pt-3 text-[11px] leading-5 text-[#817A97]">
        {total} dari {population} data terisi{population > total ? ` · ${population - total} belum diketahui` : ""}
      </p>
    </section>
  );
}

// ======================================================
// MAIN COMPONENT
// ======================================================

export default function PenggunaManager({
  initialMembers,
  initialAlumniRequests,
  initialEnrollments,
  courses,
  initialError,
}: Props) {
  const confirmDialog = useConfirmDialog();
  const supabase = useMemo(() => createClient(), []);

  const [members, setMembers] = useState<MemberRow[]>(
    initialMembers
  );

  const [alumniRequests, setAlumniRequests] = useState<AlumniRegionRow[]>(
    initialAlumniRequests
  );

  const [enrollments, setEnrollments] =
    useState<EnrollmentRow[]>(initialEnrollments);

  const [courseOptions, setCourseOptions] = useState<CourseOption[]>(courses);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterType>("all");
  const [participantCourseId, setParticipantCourseId] = useState("");
  const [activeTab, setActiveTab] = useState<"participants" | "insights">("participants");
  const [page, setPage] = useState(1);
  const [selectedMember, setSelectedMember] = useState<MemberRow | null>(null);
  const [selectedDetailMember, setSelectedDetailMember] = useState<MemberRow | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(initialError ?? "");
  const [success, setSuccess] = useState("");

  const availableCourses = useMemo(() => courseOptions.filter((course) => course.status !== "archived"), [courseOptions]);
  const courseMap = useMemo(() => new Map(courseOptions.map((course) => [course.id, course])), [courseOptions]);
  const participantMembers = useMemo(() => members.filter(isParticipant), [members]);
  const alumniLinks = useMemo(() => linkAlumniRequests(members, alumniRequests), [members, alumniRequests]);
  const alumniIds = useMemo(() => new Set([
    ...alumniLinks.values(),
    ...enrollments.filter((row) => /(^|[^a-z])alumni([^a-z]|$)/i.test(row.source ?? "")).map((row) => row.user_id),
  ]), [alumniLinks, enrollments]);
  const provinceValues = useMemo(() => buildProvinceValues(members, alumniRequests, alumniLinks), [members, alumniRequests, alumniLinks]);
  const provinceBreakdown = useMemo(() => buildBreakdown(provinceValues), [provinceValues]);
  const sourceBreakdown = useMemo(() => buildBreakdown(participantMembers.map((member) => sourceLabel(member, alumniIds))), [participantMembers, alumniIds]);
  const reasonBreakdown = useMemo(() => buildBreakdown(participantMembers.map((member) =>
    purposeLabel(member, alumniIds, alumniRequests.filter((request) => alumniLinks.get(request.id) === member.id))
  )), [participantMembers, alumniIds, alumniRequests, alumniLinks]);

  const participantRows = useMemo(
    () => buildParticipantRows(members, enrollments, participantCourseId, search, filter),
    [members, enrollments, participantCourseId, search, filter]
  );
  const pageSize = 15;
  const pageCount = Math.max(1, Math.ceil(participantRows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const displayedRows = participantRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const resetFilters = () => {
    setSearch("");
    setFilter("all");
    setParticipantCourseId("");
    setPage(1);
  };

  // ----------------------------------------------------
  // LOAD DATA FROM SUPABASE
  // ----------------------------------------------------

  const loadData = useCallback(async () => {
    setRefreshing(true);
    setError("");

    try {
      const [
        profilesResult,
        rolesResult,
        enrollmentsResult,
        alumniRequestsResult,
        coursesResult,
      ] = await Promise.all([
        supabase
          .from("profiles")
          .select(
            "id, full_name, phone, whatsapp_number, address, province, regency_city, district, acquisition_source, registration_reason, avatar_url, created_at"
          )
          .order("created_at", { ascending: false })
          .limit(500),

        supabase
          .from("user_roles")
          .select("user_id, role")
          .limit(500),

        supabase
          .from("enrollments")
          .select(
            "id, user_id, course_id, status, source, granted_at, revoked_at, created_at"
          )
          .order("created_at", { ascending: false })
          .limit(2000),

        supabase
          .from("alumni_access_requests")
          .select("id, full_name, email, status, address, province, regency_city, district, created_at, claimed_by, whatsapp_number, registration_reason")
          .order("created_at", { ascending: false })
          .limit(1000),
        supabase.from("courses").select("id, title, slug, status, price").order("title", { ascending: true }).limit(500),
      ]);

      if (profilesResult.error) {
        throw profilesResult.error;
      }

      if (rolesResult.error) {
        throw rolesResult.error;
      }

      if (enrollmentsResult.error) {
        throw enrollmentsResult.error;
      }

      if (alumniRequestsResult.error) {
        throw alumniRequestsResult.error;
      }

      if (coursesResult.error) throw coursesResult.error;
      const roleMap = new Map<string, string[]>();

      for (const item of rolesResult.data ?? []) {
        const current = roleMap.get(item.user_id) ?? [];
        if (!current.includes(item.role)) current.push(item.role);
        roleMap.set(item.user_id, current);
      }

      setMembers(
        (profilesResult.data ?? []).map((profile) => {
          const roles = roleMap.get(profile.id) ?? ["member"];
          const primaryRole = roles.includes("admin")
            ? "admin"
            : roles.includes("instructor")
              ? "instructor"
              : "member";

          return {
            ...profile,
            role: primaryRole,
            roles,
          };
        })
      );

      setAlumniRequests(
        (alumniRequestsResult.data ?? []) as AlumniRegionRow[]
      );

      setEnrollments((enrollmentsResult.data ?? []) as EnrollmentRow[]);
      const nextCourses = (coursesResult.data ?? []) as CourseOption[];
      setCourseOptions(nextCourses);
      setPage(1);
      setParticipantCourseId((current) => nextCourses.some((course) => course.id === current) ? current : "");
      return true;
    } catch (err) {
      setError(errorMessage(err, "Gagal memperbarui data peserta."));
      return false;
    } finally {
      setRefreshing(false);
    }
  }, [supabase]);

  // ----------------------------------------------------
  // ACCESS MODAL
  // ----------------------------------------------------

  function openAccess(member: MemberRow) {
    setSelectedMember(member);

    const owned = new Set(activeCoursesFor(enrollments, member.id).map((row) => row.course_id));
    setSelectedCourseId(
      availableCourses.find((course) => course.id === participantCourseId && !owned.has(course.id))?.id
      ?? availableCourses.find((course) => !owned.has(course.id))?.id
      ?? ""
    );

    setError("");
    setSuccess("");
  }

  function openDetail(member: MemberRow) {
    setSelectedDetailMember(member);
  }

  function closeDetail() {
    setSelectedDetailMember(null);
  }

  function closeAccess() {
    if (saving) return;

    setSelectedMember(null);
    setSelectedCourseId("");
  }

  // ----------------------------------------------------
  // GRANT ACCESS
  // ----------------------------------------------------

  async function grantAccess() {
    if (!selectedMember || !selectedCourseId || !availableCourses.some((course) => course.id === selectedCourseId)) {
      setError("Pilih kelas terlebih dahulu.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const existingRows = enrollments
        .filter(
          (item) =>
            item.user_id === selectedMember.id &&
            item.course_id === selectedCourseId
        )
        .sort(
          (a, b) =>
            new Date(b.created_at).getTime() -
            new Date(a.created_at).getTime()
        );

      const alreadyActive = existingRows.some(
        (item) => item.status === "active"
      );

      if (alreadyActive) {
        setSuccess(
          "Member sudah memiliki akses kelas ini."
        );
        return;
      }

      const now = new Date().toISOString();
      const latest = existingRows[0];

      if (latest) {
        const { error: updateError } = await supabase
          .from("enrollments")
          .update({
            status: "active",
            // Pertahankan bukti jalur alumni saat aksesnya diaktifkan kembali.
            source: /(^|[^a-z])alumni([^a-z]|$)/i.test(latest.source ?? "") ? latest.source : "admin",
            granted_at: now,
            revoked_at: null,
          })
          .eq("id", latest.id);

        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase
          .from("enrollments")
          .insert({
            user_id: selectedMember.id,
            course_id: selectedCourseId,
            status: "active",
            source: "admin",
            granted_at: now,
            revoked_at: null,
          });

        if (insertError) throw insertError;
      }

      const refreshed = await loadData();
      setSuccess(refreshed ? "Akses kelas berhasil diberikan." : "Akses disimpan, tetapi daftar belum diperbarui. Tutup panel dan klik Perbarui Data.");
    } catch (err) {
      setError(
        errorMessage(err, "Gagal memberikan akses kelas.")
      );
    } finally {
      setSaving(false);
    }
  }

  // ----------------------------------------------------
  // REVOKE ACCESS
  // ----------------------------------------------------

  async function revokeAccess(courseId: string) {
    if (!selectedMember) return;

    const course = courseOptions.find(
      (item) => item.id === courseId
    );

    const confirmed = await confirmDialog({
      title: "Cabut akses kelas?",
      message: `Cabut akses ${selectedMember.full_name} dari kelas "${course?.title ?? "ini"}"?`,
      confirmLabel: "Cabut akses",
      variant: "danger",
    });

    if (!confirmed) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const { error: updateError } = await supabase
        .from("enrollments")
        .update({
          status: "revoked",
          revoked_at: new Date().toISOString(),
        })
        .eq("user_id", selectedMember.id)
        .eq("course_id", courseId)
        .eq("status", "active");

      if (updateError) throw updateError;

      const refreshed = await loadData();
      setSuccess(refreshed ? "Akses kelas berhasil dicabut." : "Akses dicabut, tetapi daftar belum diperbarui. Tutup panel dan klik Perbarui Data.");
    } catch (err) {
      setError(
        errorMessage(err, "Gagal mencabut akses.")
      );
    } finally {
      setSaving(false);
    }
  }

  // ----------------------------------------------------
  // SELECTED MEMBER DATA
  // ----------------------------------------------------

  const selectedActiveCourses = useMemo(() => selectedMember ? activeCoursesFor(enrollments, selectedMember.id) : [], [selectedMember, enrollments]);
  const detailActiveCourses = useMemo(() => selectedDetailMember ? activeCoursesFor(enrollments, selectedDetailMember.id) : [], [selectedDetailMember, enrollments]);
  const selectedCourse = availableCourses.find((course) => course.id === selectedCourseId);
  const grantableCourses = availableCourses.filter((course) => !selectedActiveCourses.some((row) => row.course_id === course.id));
  const canGrant = grantableCourses.some((course) => course.id === selectedCourseId);

  return (
    <div className="pengguna-manager space-y-5 text-[#1B1730]">
      <style>{`
        .admin-ui-standard .pengguna-manager .pengguna-control {
          height: 40px !important; min-height: 40px !important;
          padding-top: 0 !important; padding-bottom: 0 !important;
          font-size: 13px !important; line-height: normal !important;
        }
        .admin-ui-standard .pengguna-manager .pengguna-control::placeholder { font-size: 13px !important; }
        .admin-ui-standard .pengguna-manager .pengguna-search { padding-left: 40px !important; padding-right: 12px !important; }
        .admin-ui-standard .pengguna-manager select.pengguna-control { padding-left: 12px !important; padding-right: 32px !important; }
        .admin-ui-standard .pengguna-manager .pengguna-action { white-space: nowrap; }
      `}</style>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Pengguna dan akses" className="flex max-w-full items-center gap-1 rounded-xl border border-[#E9E4EB] bg-[#F2F0F5] p-1">
          {([
            { id: "participants", label: "Peserta Kelas", Icon: BookOpen },
            { id: "insights", label: "Insight Peserta", Icon: BarChart3 },
          ] as const).map(({ id, label, Icon }, index) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`pengguna-tab-${id}`}
              aria-label={label}
              aria-controls={`pengguna-panel-${id}`}
              aria-selected={activeTab === id}
              tabIndex={activeTab === id ? 0 : -1}
              onClick={() => setActiveTab(id)}
              onKeyDown={(event) => {
                if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
                  event.preventDefault();
                  const next = event.key === "Home" ? "participants" : event.key === "End" ? "insights" : index === 0 ? "insights" : "participants";
                  setActiveTab(next);
                  document.getElementById(`pengguna-tab-${next}`)?.focus();
                }
              }}
              className={`inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[11px] font-semibold transition ${activeTab === id ? "bg-white text-[#4C1D82] shadow-sm" : "text-[#817A97] hover:bg-white/60 hover:text-[#4C1D82]"}`}
            >
              <Icon size={13} />
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => { setSuccess(""); void loadData(); }}
          disabled={refreshing || saving}
          className="pengguna-control inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#E9E4EB] bg-white px-4 text-[13px] font-semibold text-[#584C6E] shadow-sm hover:bg-[#F8F6FC] disabled:opacity-50"
        >
          <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
          Perbarui Data
        </button>
      </div>

      {!selectedMember && error && <div role="alert" className="rounded-xl bg-[#FFF0EF] p-3.5 text-[12px] text-[#B83D36]">{error}</div>}
      {!selectedMember && success && <div role="status" className="rounded-xl bg-[#F3EEFF] p-3.5 text-[12px] text-[#6D28D9]">{success}</div>}

      {activeTab === "participants" ? (
        <section id="pengguna-panel-participants" role="tabpanel" aria-labelledby="pengguna-tab-participants" className="overflow-hidden rounded-[20px] bg-white" style={{ boxShadow: SURFACE_SHADOW }}>
          <div className="flex flex-col gap-4 border-b border-[#F1EEF6] p-4 sm:p-6 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex min-w-0 shrink-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#6D28D9]"><Users size={20} /></div>
              <div>
                <h2 className="font-semibold text-[#211A37]">Daftar Peserta</h2>
                <p className="mt-0.5 text-[11px] text-[#817A97]">Kelola peserta dan akses kelas.</p>
              </div>
            </div>
            <div className="grid w-full min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] xl:max-w-[690px]">
              <div className="relative min-w-0">
                <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-[#9D97B4]" />
                <input
                  type="search"
                  aria-label="Cari peserta"
                  placeholder="Cari nama, nomor, ID..."
                  value={search}
                  onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                  className="pengguna-control pengguna-search block h-10 w-full min-w-0 rounded-lg border border-[#E9E4EB] bg-white pl-10 pr-3 text-[13px] outline-none"
                />
              </div>
              <div className="relative min-w-0">
                <select
                  aria-label="Filter kelas"
                  value={participantCourseId}
                  onChange={(event) => { setParticipantCourseId(event.target.value); setPage(1); }}
                  className="pengguna-control block h-10 w-full min-w-0 appearance-none rounded-lg border border-[#E9E4EB] bg-white px-3 pr-8 text-[13px]"
                >
                  <option value="">Semua kelas</option>
                  {courseOptions.map((course) => <option key={course.id} value={course.id}>{course.title}{course.status === "archived" ? " (Arsip)" : ""}</option>)}
                </select>
                <ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#817A97]" />
              </div>
              <div className="relative min-w-0">
                <select
                  aria-label="Filter status akses"
                  value={filter}
                  onChange={(event) => { setFilter(event.target.value as FilterType); setPage(1); }}
                  className="pengguna-control block h-10 w-full min-w-0 appearance-none rounded-lg border border-[#E9E4EB] bg-white px-3 pr-8 text-[13px]"
                >
                  <option value="all">Semua status</option>
                  <option value="active">Akses aktif</option>
                  <option value="inactive">Akses tidak aktif</option>
                  <option value="none">Belum ada akses</option>
                </select>
                <ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#817A97]" />
              </div>
            </div>
          </div>

          {displayedRows.length ? (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[700px] text-left text-[12px]">
                  <thead className="bg-[#F7F5FA] text-[11px] font-semibold text-[#70667F]">
                    <tr>
                      <th scope="col" className="px-5 py-3.5 sm:pl-6">Peserta</th>
                      <th scope="col" className="px-3 py-3.5">Akses kelas</th>
                      <th scope="col" className="px-3 py-3.5">Status akses</th>
                      <th scope="col" className="px-3 py-3.5">Bergabung</th>
                      <th scope="col" className="px-5 py-3.5 text-right sm:pr-6">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1EEF6]">
                    {displayedRows.map(({ member, active, status }) => (
                      <tr key={member.id} className="align-middle transition hover:bg-[#FAF9FC]">
                        <td className="px-5 py-4 sm:pl-6">
                          <div className="flex min-w-0 items-center gap-3">
                            <MemberAvatar member={member} size="sm" />
                            <div className="min-w-0">
                              <p className="break-words font-semibold text-[#211A37]">{member.full_name || "Peserta"}</p>
                              <p className="mt-0.5 text-[10px] text-[#9D97B4]">ID: {member.id.slice(0, 8)}</p>
                              {(member.whatsapp_number || member.phone) && <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#817A97]"><Phone size={11} />{member.whatsapp_number || member.phone}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="max-w-[210px] px-3 py-4">
                          {active.length ? (
                            <div className="space-y-1">
                              {active.map((enrollment) => <div key={enrollment.id} className="flex items-start gap-1.5 text-[#584C6E]"><BookOpen size={13} className="mt-0.5 shrink-0 text-[#6D28D9]" /><span className="min-w-0 break-words">{courseMap.get(enrollment.course_id)?.title ?? "Kelas tidak ditemukan"}</span></div>)}
                            </div>
                          ) : <span className="text-[#9D97B4]">—</span>}
                        </td>
                        <td className="px-3 py-4"><AccessStatus status={status} /></td>
                        <td className="whitespace-nowrap px-3 py-4 text-[11px] text-[#817A97]">{formatDate(member.created_at)}</td>
                        <td className="px-5 py-4 sm:pr-6">
                          <div className="flex items-center justify-end gap-2">
                            <button type="button" onClick={() => openDetail(member)} className="pengguna-action inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#E9E4EB] bg-white px-3 text-[12px] font-semibold text-[#584C6E] hover:bg-[#F8F6FD]"><Eye size={14} /> Detail</button>
                            <button type="button" onClick={() => openAccess(member)} disabled={refreshing} className="pengguna-action app-primary-button inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold disabled:opacity-50"><LockKeyhole size={14} /> Kelola Akses</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="divide-y divide-[#F1EEF6] md:hidden">
                {displayedRows.map(({ member, active, status }) => (
                  <article key={member.id} className="space-y-3 p-4">
                    <div className="flex items-start gap-3">
                      <MemberAvatar member={member} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-[13px] font-semibold text-[#211A37]">{member.full_name || "Peserta"}</p>
                        <p className="mt-1 text-[11px] text-[#817A97]">{member.whatsapp_number || member.phone || `ID: ${member.id.slice(0, 8)}`}</p>
                        <p className="mt-1 text-[10px] text-[#9D97B4]">Bergabung {formatDate(member.created_at)}</p>
                      </div>
                      <AccessStatus status={status} />
                    </div>
                    {active.length > 0 && <div className="space-y-1 rounded-lg bg-[#F8F7FC] p-3 text-[12px]">
                      {active.map((enrollment) => <div key={enrollment.id} className="flex items-start gap-2"><BookOpen size={14} className="shrink-0 text-[#6D28D9]" />{courseMap.get(enrollment.course_id)?.title ?? "Kelas tidak ditemukan"}</div>)}
                    </div>}
                    <div className="flex gap-2">
                      <button type="button" onClick={() => openDetail(member)} className="pengguna-action inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-[#E9E4EB] bg-white text-[12px] font-semibold text-[#584C6E]"><Eye size={14} /> Detail</button>
                      <button type="button" onClick={() => openAccess(member)} disabled={refreshing} className="pengguna-action app-primary-button inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg text-[12px] font-semibold disabled:opacity-50"><LockKeyhole size={14} /> Kelola Akses</button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          ) : (
            <div className="px-5 py-12 text-center">
              <Users size={30} className="mx-auto text-[#AAA5B8]" />
              <p className="mt-3 text-[13px] font-semibold text-[#584C6E]">{members.length ? "Tidak ada peserta yang sesuai." : "Belum ada peserta."}</p>
              {(search || filter !== "all" || participantCourseId) && <button type="button" onClick={resetFilters} className="mt-3 inline-flex items-center justify-center rounded-lg bg-[#F3EEFF] px-4 text-[12px] font-semibold text-[#6D28D9]">Reset filter</button>}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F1EEF6] px-4 py-3.5 sm:px-6">
            <p className="text-[11px] text-[#817A97]" aria-live="polite">
              {participantRows.length ? `${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, participantRows.length)} dari ${participantRows.length} peserta` : "0 peserta"}
            </p>
            {pageCount > 1 && (
              <div className="flex items-center gap-2">
                <button type="button" title="Halaman sebelumnya" aria-label="Halaman sebelumnya" onClick={() => setPage(currentPage - 1)} disabled={currentPage <= 1} className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E9E4EB] text-[#584C6E] hover:bg-[#F8F6FD] disabled:opacity-40"><ChevronLeft size={16} /></button>
                <span className="text-[11px] tabular-nums text-[#817A97]">{currentPage} / {pageCount}</span>
                <button type="button" title="Halaman berikutnya" aria-label="Halaman berikutnya" onClick={() => setPage(currentPage + 1)} disabled={currentPage >= pageCount} className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E9E4EB] text-[#584C6E] hover:bg-[#F8F6FD] disabled:opacity-40"><ChevronRight size={16} /></button>
              </div>
            )}
          </div>
        </section>
      ) : (
        <section id="pengguna-panel-insights" role="tabpanel" aria-labelledby="pengguna-tab-insights" className="rounded-[20px] bg-white p-4 sm:p-6" style={{ boxShadow: SURFACE_SHADOW }}>
          <div className="mb-5 flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#6D28D9]"><BarChart3 size={20} /></div>
            <div>
              <h2 className="font-semibold text-[#211A37]">Insight Pendaftaran</h2>
              <p className="mt-1 text-[12px] leading-5 text-[#817A97]">Persentase dihitung dari jawaban yang diketahui pada masing-masing diagram.</p>
            </div>
          </div>
          <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 min-[1350px]:grid-cols-3">
            <InsightBreakdown title="Asal provinsi" description="Peserta dan pengajuan alumni yang tidak ditolak." icon={MapPin} items={provinceBreakdown} population={provinceValues.length} />
            <InsightBreakdown title="Sumber informasi kelas" description="Jawaban peserta dan akun dari jalur alumni." icon={Megaphone} items={sourceBreakdown} population={participantMembers.length} />
            <InsightBreakdown title="Tujuan mengikuti kelas" description="Tujuan belajar yang diisi peserta." icon={Target} items={reasonBreakdown} population={participantMembers.length} />
          </div>
          <p className="mt-4 text-[11px] leading-5 text-[#817A97]">Alumni teridentifikasi dari pengajuan atau riwayat akses. Jawaban TikTok, Instagram, serta sumber lain yang memang diisi peserta tetap dipertahankan. Data tanpa jawaban tidak dimasukkan ke persentase.</p>
        </section>
      )}

      <footer className="flex flex-col items-center justify-center gap-1.5 py-3 text-center">
        <div className="flex items-center gap-2 text-[11px] font-semibold text-[#9D97B4]"><GraduationCap size={15} /> Kiki Creator Class</div>
        <p className="text-[10px] text-[#AAA5B8]">© 2026 Kiki Creator Class. All rights reserved.</p>
      </footer>

      {selectedMember && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#211A37]/55 p-3 backdrop-blur-[5px] sm:p-6"
          onClick={closeAccess}
        >

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="access-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-[720px] flex-col overflow-hidden rounded-[25px] bg-white shadow-[0_25px_90px_rgba(0,0,0,0.22)] sm:max-h-[88dvh] sm:rounded-[28px]"
          >

            {/* MODAL HEADER */}

            <div className="flex shrink-0 items-center justify-between bg-[#5B21B6] px-5 py-5 text-white sm:px-7 sm:py-6">

              <div className="flex min-w-0 items-center gap-3">

                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15">
                  <LockKeyhole size={21} />
                </div>

                <div className="min-w-0">
                  <h3
                    id="access-modal-title"
                    className="mt-1.5 text-[16px] font-semibold tracking-tight sm:text-[17px]"
                  >
                    Kelola Akses Kelas
                  </h3>

                  <p className="mt-1 truncate text-[11px] text-[#E3D8FF]">
                    Atur hak akses pembelajaran member.
                  </p>
                </div>

              </div>

              <button
                type="button"
                onClick={closeAccess}
                disabled={saving}
                aria-label="Tutup modal"
                className="ml-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50"
              >
                <X size={19} />
              </button>

            </div>

            {/* MODAL BODY */}

            <div className="space-y-6 overflow-y-auto overscroll-contain p-5 sm:p-7">

              {/* ALERT */}

              {error && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#FFF0EF] p-3.5 text-[11px] font-medium text-[#B83D36]"
                >
                  {error}
                </div>
              )}

              {success && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-xl bg-[#F3EEFF] p-3.5 text-[11px] font-semibold text-[#6D28D9]"
                >
                  <CheckCircle2 size={16} />
                  {success}
                </div>
              )}

              {/* MEMBER PROFILE */}

              <section className="flex items-center gap-4 rounded-[20px] bg-[#F7F6FC] p-4 sm:p-5">

                <MemberAvatar
                  member={selectedMember}
                  size="lg"
                />

                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-[#211A37]">
                    {selectedMember.full_name}
                  </p>

                  <p className="mt-1 flex items-center gap-1.5 text-[11px] text-[#9D97B4]">
                    <Phone size={12} />
                    {selectedMember.whatsapp_number || selectedMember.phone ||
                      "Nomor belum tersedia"}
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <RoleBadges roles={selectedMember.roles} compact />

                  </div>
                </div>

              </section>

              {/* GRANT ACCESS */}

              <section className="rounded-[22px] bg-[#F8F7FC] p-4 sm:p-5">

                <div className="flex items-start gap-3">

                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F1EBFF] text-[#6D28D9]">
                    <Plus size={20} />
                  </div>

                  <div>
                    <h4 className="text-[13px] font-semibold text-[#211A37]">
                      Berikan Akses Baru
                    </h4>

                    <p className="mt-1 text-[11px] leading-5 text-[#9D97B4]">
                      Pilih kelas yang akan diberikan kepada
                      member ini.
                    </p>
                  </div>

                </div>

                {grantableCourses.length === 0 ? (
                  <div className="mt-4 rounded-xl bg-[#FFF6E6] p-4 text-[11px] font-medium text-[#996B20]">
                    {availableCourses.length === 0 ? "Belum ada kelas yang tersedia." : "Semua kelas yang tersedia sudah aktif untuk peserta ini."}
                  </div>
                ) : (
                  <div className="mt-5">

                    <label
                      htmlFor="access-course"
                      className="mb-2 block text-[11px] font-semibold text-[#6C6280]"
                    >
                      Pilih Kelas
                    </label>

                    <div className="flex flex-col gap-3 sm:flex-row">

                      <select
                        id="access-course"
                        value={canGrant ? selectedCourseId : ""}
                        onChange={(e) =>
                          setSelectedCourseId(e.target.value)
                        }
                        disabled={saving}
                        className="h-12 min-w-0 flex-1 rounded-xl border border-transparent bg-white px-4 text-[12px] font-medium text-[#584C6E] outline-none focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20 disabled:opacity-60"
                      >
                        <option value="">Pilih kelas</option>
                        {grantableCourses.map((course) => (
                          <option
                            key={course.id}
                            value={course.id}
                          >
                            {course.title}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => void grantAccess()}
                        disabled={saving || !canGrant}
                        className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#6D28D9] px-4 text-[12px] font-semibold text-white transition hover:bg-[#5B21B6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {saving ? (
                          <RefreshCw
                            size={15}
                            className="animate-spin"
                          />
                        ) : (
                          <Plus size={16} />
                        )}

                        Berikan Akses
                      </button>

                    </div>

                    {selectedCourse && canGrant && (
                      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-[#F3EEFF] px-3.5 py-3">
                        <div className="min-w-0">
                          <p className="text-[10px] text-[#9D97B4]">
                            Kelas yang dipilih
                          </p>

                          <p className="mt-1 truncate text-[11px] font-semibold text-[#584C6E]">
                            {selectedCourse.title}
                          </p>
                        </div>

                        <p className="shrink-0 text-[11px] font-semibold text-[#6D28D9]">
                          {formatPrice(selectedCourse.price)}
                        </p>
                      </div>
                    )}

                  </div>
                )}

              </section>

              {/* ACTIVE COURSES */}

              <section>

                <div className="mb-4 flex items-center justify-between gap-3">

                  <div>
                    <h4 className="text-[14px] font-semibold text-[#211A37]">
                      Kelas yang Dimiliki
                    </h4>

                    <p className="mt-1 text-[11px] text-[#9D97B4]">
                      Daftar akses kelas aktif member.
                    </p>
                  </div>

                  <span className="shrink-0 rounded-full bg-[#F1EBFF] px-3 py-1.5 text-[10px] font-semibold text-[#6D28D9]">
                    {selectedActiveCourses.length} Kelas
                  </span>

                </div>

                {selectedActiveCourses.length === 0 ? (
                  <div className="rounded-[20px] bg-[#F8F7FC] px-5 py-9 text-center">

                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F4F0FF] text-[#6D28D9]">
                      <BookOpen size={23} />
                    </div>

                    <p className="mt-4 text-[12px] font-semibold text-[#6C6280]">
                      Belum memiliki akses kelas
                    </p>

                    <p className="mt-1 text-[10px] text-[#9D97B4]">
                      Berikan akses kelas menggunakan pilihan di atas.
                    </p>

                  </div>
                ) : (
                  <div className="space-y-3">

                    {selectedActiveCourses.map((item) => {
                      const course = courseOptions.find(
                        (c) => c.id === item.course_id
                      );

                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 rounded-[18px] bg-[#F8F7FC] p-3.5 sm:p-4"
                        >

                          <div className="flex min-w-0 items-center gap-3">

                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1EBFF] text-[#6D28D9]">
                              <BookOpen size={19} />
                            </div>

                            <div className="min-w-0">
                              <p className="truncate text-[12px] font-semibold text-[#584C6E]">
                                {course?.title ??
                                  "Kelas tidak ditemukan"}
                              </p>

                              <p className="mt-1 text-[10px] text-[#9D97B4]">
                                Aktif sejak{" "}
                                {formatDate(item.granted_at)}
                              </p>
                            </div>

                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              void revokeAccess(item.course_id)
                            }
                            disabled={saving}
                            title="Cabut akses kelas"
                            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#FCECEA] px-3 text-[11px] font-semibold text-[#B94740] transition hover:bg-[#F8DCD9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B94740] disabled:opacity-50"
                          >
                            <Ban size={13} />
                            <span className="hidden sm:inline">
                              Cabut
                            </span>
                          </button>

                        </div>
                      );
                    })}

                  </div>
                )}

              </section>

            </div>

            {/* MODAL FOOTER */}

            <div className="flex shrink-0 items-center justify-between gap-3 bg-white px-5 py-4 shadow-[0_-5px_20px_rgba(20,50,45,0.045)] sm:px-7">

              <p className="hidden text-[11px] text-[#9D97B4] sm:block">
                Pengaturan akses member
              </p>

              <button
                type="button"
                onClick={closeAccess}
                disabled={saving}
                className="ml-auto inline-flex h-11 items-center justify-center rounded-xl bg-[#F6F2FC] px-4 text-[12px] font-semibold text-[#6C6280] transition hover:bg-[#EEE7FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] disabled:opacity-50"
              >
                Selesai
              </button>

            </div>

          </div>

        </div>
      )}

      {/* =====================================================
          DETAIL PESERTA - READ ONLY
      ===================================================== */}
      {selectedDetailMember && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-[#211A37]/55 p-2 backdrop-blur-[4px] sm:p-4"
          onClick={closeDetail}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="member-detail-title"
            onClick={(event) => event.stopPropagation()}
            className="flex w-[calc(100vw-24px)] max-w-[680px] max-h-[82dvh] min-h-0 flex-col overflow-hidden rounded-[20px] bg-white shadow-[0_20px_60px_rgba(0,0,0,0.20)] sm:rounded-[22px]"
            style={{ width: "calc(100vw - 24px)", maxWidth: "680px", maxHeight: "82dvh" }}
          >
            <div className="flex shrink-0 items-center justify-between bg-[#5B21B6] px-4 py-3.5 text-white sm:px-5 sm:py-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                  <UserRound size={19} />
                </div>
                <div className="min-w-0">
                  <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#D8C7FF]">Profil Peserta</p>
                  <h3 id="member-detail-title" className="mt-1 text-[16px] font-semibold">Detail Peserta</h3>
                  <p className="mt-0.5 truncate text-[10px] text-[#E3D8FF]">Informasi pendaftaran dan tujuan belajar.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeDetail}
                aria-label="Tutup detail peserta"
                className="ml-3 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3.5 sm:p-5">
              <section className="flex items-center gap-3 rounded-[16px] bg-[#F7F6FC] p-3 sm:p-4">
                <MemberAvatar member={selectedDetailMember} size="lg" />
                <div className="min-w-0 flex-1">
                  <h4 className="truncate text-[14px] font-semibold text-[#211A37]">{selectedDetailMember.full_name}</h4>
                  <p className="mt-1 text-[10px] text-[#9D97B4]">ID: {selectedDetailMember.id}</p>
                  <div className="mt-2"><RoleBadges roles={selectedDetailMember.roles} compact /></div>
                </div>
              </section>

              <section className="rounded-[16px] border border-[#EEEAF7] p-3 sm:p-4">
                <div className="mb-2.5 flex items-center gap-2">
                  <UserRound size={16} className="text-[#6D28D9]" />
                  <h4 className="text-[13px] font-semibold text-[#211A37]">Informasi peserta</h4>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-xl bg-[#F8F7FC] p-2.5">
                    <p className="text-[9px] font-bold uppercase tracking-wide text-[#9D97B4]">Nomor WhatsApp</p>
                    <p className="mt-1 break-words text-[11px] font-semibold text-[#584C6E]">{selectedDetailMember.whatsapp_number || selectedDetailMember.phone || "Belum diisi"}</p>
                  </div>
                  <div className="rounded-xl bg-[#F8F7FC] p-2.5">
                    <p className="text-[9px] font-bold uppercase tracking-wide text-[#9D97B4]">Tanggal bergabung</p>
                    <p className="mt-1 text-[11px] font-semibold text-[#584C6E]">{formatDate(selectedDetailMember.created_at)}</p>
                  </div>
                  <div className="rounded-xl bg-[#F8F7FC] p-3 sm:col-span-2">
                    <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wide text-[#9D97B4]"><MapPin size={11} /> Domisili / asal daerah</p>
                    <p className="mt-1 break-words text-[11px] font-semibold leading-5 text-[#584C6E]">{selectedDetailMember.regency_city && selectedDetailMember.province
                      ? `${selectedDetailMember.regency_city}, ${selectedDetailMember.province}`
                      : selectedDetailMember.address || "Belum diisi"}</p>
                  </div>
                </div>
              </section>

              <section className="rounded-[16px] border border-[#EEEAF7] p-3 sm:p-4">
                <div className="mb-2.5 flex items-center gap-2">
                  <Megaphone size={16} className="text-[#6D28D9]" />
                  <h4 className="text-[13px] font-semibold text-[#211A37]">Jawaban formulir pendaftaran</h4>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-xl bg-[#F8F7FC] p-2.5">
                    <p className="text-[9px] font-bold uppercase tracking-wide text-[#9D97B4]">Mengetahui kelas dari</p>
                    <p className="mt-1 break-words text-[11px] font-semibold leading-5 text-[#584C6E]">{sourceLabel(selectedDetailMember, alumniIds) || "Belum diisi / data lama"}</p>
                  </div>
                  <div className="rounded-xl bg-[#F8F7FC] p-2.5">
                    <p className="text-[9px] font-bold uppercase tracking-wide text-[#9D97B4]">Tujuan mengikuti kelas</p>
                    <p className="mt-1 break-words text-[11px] font-semibold leading-5 text-[#584C6E]">{purposeLabel(selectedDetailMember, alumniIds, alumniRequests.filter((request) => alumniLinks.get(request.id) === selectedDetailMember.id)) || "Belum diisi / data lama"}</p>
                  </div>
                </div>
              </section>

              <section className="rounded-[16px] border border-[#EEEAF7] p-3 sm:p-4">
                <div className="mb-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <BookOpen size={16} className="text-[#6D28D9]" />
                    <h4 className="text-[13px] font-semibold text-[#211A37]">Kelas yang diikuti</h4>
                  </div>
                  <span className="rounded-full bg-[#F3EEFF] px-2.5 py-1 text-[9px] font-semibold text-[#6D28D9]">{detailActiveCourses.length} kelas aktif</span>
                </div>
                {detailActiveCourses.length > 0 ? (
                  <div className="space-y-2">
                    {detailActiveCourses.map((enrollment) => {
                      const course = courseOptions.find((item) => item.id === enrollment.course_id);
                      return (
                        <div key={enrollment.id} className="flex items-center justify-between gap-3 rounded-xl bg-[#F8F7FC] px-3 py-2.5">
                          <p className="min-w-0 truncate text-[11px] font-semibold text-[#584C6E]">{course?.title || "Kelas tidak ditemukan"}</p>
                          <span className="shrink-0 text-[9px] text-[#9D97B4]">Aktif sejak {formatDate(enrollment.granted_at || enrollment.created_at)}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-xl bg-[#F8F7FC] px-3 py-4 text-center text-[11px] text-[#9D97B4]">Peserta belum memiliki akses kelas aktif.</p>
                )}
              </section>
            </div>

            <div className="flex shrink-0 justify-end border-t border-[#F1EEF6] px-4 py-3 sm:px-5 sm:py-3">
              <button type="button" onClick={closeDetail} className="inline-flex h-9 min-h-0 items-center justify-center rounded-lg bg-[#F3EEFF] px-4 text-[11px] font-semibold text-[#6D28D9] transition hover:bg-[#EAE1FF]">Tutup Detail</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
