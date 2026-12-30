import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  Clock3,
  CreditCard,
  Landmark,
  Percent,
  ShoppingCart,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";

type DashboardOrder = {
  id: string;
  user_id: string;
  invoice_number: string;
  status: string;
  total: number | string;
  currency: string;
  created_at: string;
};

type DashboardProfile = {
  id: string;
  full_name: string | null;
  created_at: string;
};

function formatCurrency(value: number | string, currency = "IDR") {
  const safeCurrency = /^[A-Z]{3}$/.test(currency) ? currency : "IDR";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: safeCurrency,
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function formatCompactCurrency(value: number) {
  return new Intl.NumberFormat("id-ID", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function orderStatusLabel(status: string) {
  const labels: Record<string, string> = {
    paid: "Berhasil",
    waiting_verification: "Menunggu Verifikasi",
    pending_payment: "Menunggu Bayar",
    rejected: "Ditolak",
    cancelled: "Dibatalkan",
  };
  return labels[status] ?? status;
}

function orderStatusStyle(status: string) {
  switch (status) {
    case "paid":
      return "border-emerald-100 bg-emerald-50 text-emerald-700";
    case "waiting_verification":
      return "border-amber-100 bg-amber-50 text-amber-700";
    case "rejected":
      return "border-rose-100 bg-rose-50 text-rose-700";
    default:
      return "border-slate-200 bg-slate-50 text-slate-600";
  }
}

function getInitial(name: string) {
  return name.trim().charAt(0).toUpperCase() || "M";
}

function AdminLoading() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="h-32 animate-pulse rounded-2xl bg-white shadow-sm"
          />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-24 animate-pulse rounded-2xl bg-white shadow-sm"
          />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="h-72 animate-pulse rounded-3xl bg-white shadow-sm lg:col-span-7" />
        <div className="h-72 animate-pulse rounded-3xl bg-white shadow-sm lg:col-span-5" />
      </div>
    </div>
  );
}

async function AdminDashboard() {
  await connection();

  const supabase = await createClient();

  const [
    coursesResult,
    publishedCoursesResult,
    profilesResult,
    ordersResult,
    waitingPaymentsResult,
    pendingWithdrawalsResult,
    pendingAlumniResult,
  ] = await Promise.all([
    supabase.from("courses").select("*", { count: "exact", head: true }),
    supabase
      .from("courses")
      .select("*", { count: "exact", head: true })
      .eq("status", "published"),
    supabase
      .from("profiles")
      .select("id, full_name, created_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .limit(2000),
    supabase
      .from("orders")
      .select("id, user_id, invoice_number, status, total, currency, created_at")
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase
      .from("payments")
      .select("*", { count: "exact", head: true })
      .eq("status", "waiting_verification"),
    supabase
      .from("mentor_withdrawal_requests")
      .select("*", { count: "exact", head: true })
      .in("status", ["pending", "processing"]),
    supabase
      .from("alumni_access_requests")
      .select("*", { count: "exact", head: true })
      .eq("status", "pending"),
  ]);

  const totalCourses = coursesResult.count ?? 0;
  const publishedCourses = publishedCoursesResult.count ?? 0;
  const totalAccounts = profilesResult.count ?? 0;

  const profiles = (profilesResult.data ?? []) as DashboardProfile[];
  const profileMap = new Map(
    profiles.map((profile) => [profile.id, profile.full_name]),
  );

  const orders = (ordersResult.data ?? []) as DashboardOrder[];
  const paidOrders = orders.filter((order) => order.status === "paid");
  const totalRevenue = paidOrders.reduce(
    (sum, order) => sum + (Number(order.total) || 0),
    0,
  );

  const thirtyDaysAgoMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const newAccounts30d = profiles.filter((profile) => {
    const ts = new Date(profile.created_at).getTime();
    return Number.isFinite(ts) && ts >= thirtyDaysAgoMs;
  }).length;

  const waitingPaymentsCount = waitingPaymentsResult.count ?? 0;
  const pendingWithdrawalsCount = pendingWithdrawalsResult.count ?? 0;
  const pendingAlumniCount = pendingAlumniResult.count ?? 0;
  const totalPendingActions =
    waitingPaymentsCount + pendingWithdrawalsCount + pendingAlumniCount;

  // Bangun grafik pendapatan 6 bulan terakhir dari pesanan paid
  const now = new Date();
  const monthlyBuckets: Array<{
    key: string;
    label: string;
    total: number;
    count: number;
  }> = [];

  for (let offset = 5; offset >= 0; offset -= 1) {
    const monthStart = new Date(
      now.getFullYear(),
      now.getMonth() - offset,
      1,
      0,
      0,
      0,
      0,
    );
    const monthEnd = new Date(
      monthStart.getFullYear(),
      monthStart.getMonth() + 1,
      0,
      23,
      59,
      59,
      999,
    );

    const monthOrders = paidOrders.filter((order) => {
      const ts = new Date(order.created_at).getTime();
      return (
        Number.isFinite(ts) &&
        ts >= monthStart.getTime() &&
        ts <= monthEnd.getTime()
      );
    });

    monthlyBuckets.push({
      key: `${monthStart.getFullYear()}-${monthStart.getMonth()}`,
      label: new Intl.DateTimeFormat("id-ID", {
        month: "short",
        year: "2-digit",
      }).format(monthStart),
      total: monthOrders.reduce(
        (sum, order) => sum + (Number(order.total) || 0),
        0,
      ),
      count: monthOrders.length,
    });
  }

  const maxMonthlyRevenue = Math.max(
    ...monthlyBuckets.map((item) => item.total),
    1,
  );
  const revenue6Months = monthlyBuckets.reduce(
    (sum, item) => sum + item.total,
    0,
  );

  const recentOrders = orders.slice(0, 5);

  const hasError = [
    coursesResult.error,
    profilesResult.error,
    ordersResult.error,
  ].some(Boolean);

  const kpiCards = [
    {
      label: "Total Pendapatan",
      value: formatCurrency(totalRevenue),
      note: `${paidOrders.length.toLocaleString("id-ID")} pesanan berhasil (paid)`,
      href: "/admin/pendapatan",
      icon: Wallet,
      iconClass: "bg-violet-50 text-violet-700",
      accent: "border-t-violet-600",
    },
    {
      label: "Total Akun",
      value: totalAccounts.toLocaleString("id-ID"),
      note: `+${newAccounts30d.toLocaleString("id-ID")} akun baru dalam 30 hari`,
      href: "/admin/pengguna",
      icon: Users,
      iconClass: "bg-sky-50 text-sky-700",
      accent: "border-t-sky-500",
    },
    {
      label: "Total Kelas",
      value: totalCourses.toLocaleString("id-ID"),
      note: `${publishedCourses.toLocaleString("id-ID")} kelas dipublikasikan`,
      href: "/admin/kelas",
      icon: BookOpen,
      iconClass: "bg-emerald-50 text-emerald-700",
      accent: "border-t-emerald-500",
    },
    {
      label: "Perlu Tindakan",
      value: totalPendingActions.toLocaleString("id-ID"),
      note:
        totalPendingActions > 0
          ? "Antrean verifikasi & persetujuan"
          : "Semua antrean sudah ditangani",
      href:
        waitingPaymentsCount > 0
          ? "/admin/pembayaran"
          : pendingWithdrawalsCount > 0
            ? "/admin/pendapatan"
            : "/admin/alumni",
      icon: totalPendingActions > 0 ? Clock3 : CheckCircle2,
      iconClass:
        totalPendingActions > 0
          ? "bg-amber-50 text-amber-700"
          : "bg-teal-50 text-teal-700",
      accent:
        totalPendingActions > 0 ? "border-t-amber-500" : "border-t-teal-500",
    },
  ];

  const actionItems = [
    {
      title: "Verifikasi Pembayaran",
      count: waitingPaymentsCount,
      emptyText: "Tidak ada bukti bayar menunggu",
      activeText: "pembayaran menunggu konfirmasi",
      href: "/admin/pembayaran",
      icon: CreditCard,
    },
    {
      title: "Penarikan Dana Mentor",
      count: pendingWithdrawalsCount,
      emptyText: "Tidak ada pengajuan penarikan",
      activeText: "pengajuan perlu diproses",
      href: "/admin/pendapatan",
      icon: Landmark,
    },
    {
      title: "Pengajuan Akses Alumni",
      count: pendingAlumniCount,
      emptyText: "Tidak ada pengajuan alumni baru",
      activeText: "pengajuan menunggu review",
      href: "/admin/alumni",
      icon: UserPlus,
    },
  ];

  const quickLinks = [
    {
      title: "Manajemen Kelas",
      subtitle: "Buat & publikasikan kelas",
      href: "/admin/kelas",
      icon: BookOpen,
    },
    {
      title: "Manajemen Materi",
      subtitle: "Atur bab & video belajar",
      href: "/admin/materi",
      icon: BookOpenCheck,
    },
    {
      title: "Pengguna & Akses",
      subtitle: "Kelola member & akses",
      href: "/admin/pengguna",
      icon: Users,
    },
    {
      title: "Transaksi",
      subtitle: "Pantau seluruh pesanan",
      href: "/admin/transaksi",
      icon: ShoppingCart,
    },
    {
      title: "Promo & Voucher",
      subtitle: "Atur kode diskon kelas",
      href: "/admin/promo",
      icon: Percent,
    },
    {
      title: "Analisis Platform",
      subtitle: "Cek tren aktivitas member",
      href: "/admin/analisis",
      icon: BarChart3,
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* HEADER */}
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#241638]">
            Ringkasan Platform
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Pantau performa pendapatan, antrean verifikasi, dan aktivitas
            terbaru Kiki Creator Class.
          </p>
        </div>

        <Link
          href="/admin/pendapatan"
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2 text-xs font-semibold text-violet-900 transition hover:bg-violet-100 sm:self-auto"
        >
          <TrendingUp size={14} />
          <span>Laporan Pendapatan</span>
        </Link>
      </section>

      {hasError && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800"
        >
          Sebagian data ringkasan belum berhasil dimuat. Silakan periksa koneksi
          database Anda.
        </div>
      )}

      {/* KPI CARDS */}
      <section
        aria-label="Ringkasan statistik utama"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        {kpiCards.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`group min-w-0 rounded-2xl border border-slate-100 border-t-[3px] ${item.accent} bg-white p-4 shadow-[0_8px_28px_rgba(29,20,54,0.045)] transition hover:-translate-y-0.5 hover:border-slate-200 sm:p-5`}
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
              <p className="mt-3 break-words text-2xl font-extrabold tracking-tight tabular-nums text-[#241638]">
                {item.value}
              </p>
              <p className="mt-1.5 text-[10px] leading-4 text-slate-400">
                {item.note}
              </p>
            </Link>
          );
        })}
      </section>

      {/* ACTION CENTER */}
      <section aria-label="Antrean perlu tindakan">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {actionItems.map((item) => {
            const Icon = item.icon;
            const hasPending = item.count > 0;
            return (
              <Link
                key={item.title}
                href={item.href}
                className={`group flex items-center justify-between gap-3 rounded-2xl border p-4 transition ${
                  hasPending
                    ? "border-amber-200 bg-amber-50/70 hover:bg-amber-50"
                    : "border-slate-100 bg-white hover:border-violet-200 hover:bg-violet-50/30"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      hasPending
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <Icon size={17} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#241638]">
                      {item.title}
                    </p>
                    <p
                      className={`mt-0.5 truncate text-[11px] ${
                        hasPending
                          ? "font-semibold text-amber-800"
                          : "text-slate-400"
                      }`}
                    >
                      {hasPending
                        ? `${item.count} ${item.activeText}`
                        : item.emptyText}
                    </p>
                  </div>
                </div>

                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
                    hasPending
                      ? "bg-amber-200/70 text-amber-900 group-hover:translate-x-0.5"
                      : "bg-slate-50 text-slate-400 group-hover:bg-violet-100 group-hover:text-violet-700"
                  }`}
                >
                  <ArrowRight size={14} />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* MAIN 2-COLUMN WORKSPACE: REVENUE CHART + RECENT ORDERS */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 6-Month Revenue Chart */}
        <section className="rounded-3xl border border-slate-100 bg-white p-5 shadow-[0_8px_30px_rgba(29,20,54,0.045)] sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#241638] sm:text-base">
                Tren Pendapatan (6 Bulan Terakhir)
              </h3>
              <p className="mt-1 text-[11px] text-slate-500">
                Akumulasi pembayaran kelas berstatus berhasil per bulan.
              </p>
            </div>

            <div className="text-right">
              <p className="text-[10px] font-medium text-slate-400">
                Total 6 bulan
              </p>
              <p className="text-sm font-extrabold tabular-nums text-[#260047]">
                {formatCurrency(revenue6Months)}
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-6 items-end gap-2 sm:gap-3">
            {monthlyBuckets.map((month) => {
              const heightPct =
                month.total > 0
                  ? Math.max(10, Math.round((month.total / maxMonthlyRevenue) * 100))
                  : 3;

              return (
                <div
                  key={month.key}
                  className="flex min-w-0 flex-col items-center gap-2"
                >
                  <span
                    className="max-w-full truncate text-[9px] font-semibold tabular-nums text-slate-500 sm:text-[10px]"
                    title={formatCurrency(month.total)}
                  >
                    {month.total > 0 ? `Rp ${formatCompactCurrency(month.total)}` : "—"}
                  </span>

                  <div
                    className="flex h-36 w-full items-end overflow-hidden rounded-xl bg-slate-50 p-1.5 sm:h-40"
                    title={`${month.label}: ${formatCurrency(month.total)} (${month.count} pesanan)`}
                  >
                    <div
                      className={`w-full rounded-lg transition-all duration-500 ${
                        month.total > 0
                          ? "bg-gradient-to-t from-[#260047] to-violet-500"
                          : "bg-slate-200/70"
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>

                  <span className="text-[10px] font-bold text-slate-500">
                    {month.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Recent Orders */}
        <section className="flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-[0_8px_30px_rgba(29,20,54,0.045)] lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-sm font-bold text-[#241638]">
                  Transaksi Terbaru
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  5 pesanan terakhir yang masuk.
                </p>
              </div>
              <Link
                href="/admin/transaksi"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-700 hover:text-violet-900"
              >
                Semua
                <ArrowUpRight size={13} />
              </Link>
            </div>

            {recentOrders.length === 0 ? (
              <div className="px-5 py-14 text-center text-xs text-slate-400">
                Belum ada transaksi yang tercatat.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentOrders.map((order) => {
                  const memberName =
                    profileMap.get(order.user_id)?.trim() || "Member";

                  return (
                    <div
                      key={order.id}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-slate-50/70"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-[11px] font-bold text-violet-700">
                          {getInitial(memberName)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-800">
                            {memberName}
                          </p>
                          <p className="mt-0.5 text-[10px] text-slate-400">
                            {formatDateTime(order.created_at)}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-xs font-bold tabular-nums text-[#241638]">
                          {formatCurrency(order.total, order.currency)}
                        </p>
                        <span
                          className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[9px] font-semibold ${orderStatusStyle(order.status)}`}
                        >
                          {orderStatusLabel(order.status)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* QUICK ACTIONS */}
      <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-[0_8px_28px_rgba(29,20,54,0.035)]">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#241638]">Akses Cepat</h3>
          <span className="text-[11px] text-slate-400">
            Pintasan menu pengelolaan utama
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {quickLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.title}
                href={item.href}
                className="group flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-3.5 py-3 transition hover:border-violet-200 hover:bg-violet-50/40"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-violet-700 shadow-sm">
                    <Icon size={16} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-800">
                      {item.title}
                    </p>
                    <p className="truncate text-[10px] text-slate-400">
                      {item.subtitle}
                    </p>
                  </div>
                </div>
                <ArrowUpRight
                  size={15}
                  className="shrink-0 text-slate-400 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-violet-700"
                />
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdminDashboard />
    </Suspense>
  );
}
