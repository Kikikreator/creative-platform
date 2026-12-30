"use client";

import { useConfirmDialog } from "@/components/ui/confirm-dialog-provider";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock3,
  CreditCard,
  Eye,
  FileText,
  RefreshCw,
  Search,
  UserRound,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { reviewPayment } from "./actions";

// ======================================================
// TYPES
// ======================================================

export type PaymentRow = {
  id: string;
  order_id: string;
  payment_method_id: string | null;
  amount: number | string;
  proof_path: string | null;
  status: string;
  rejection_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
};

export type OrderRow = {
  id: string;
  user_id: string;
  invoice_number: string;
  status: string;
  subtotal: number | string;
  discount: number | string;
  total: number | string;
  currency: string;
  created_at: string;
  updated_at: string;
};

export type OrderItemRow = {
  id: string;
  order_id: string;
  course_id: string;
  course_title_snapshot: string;
  unit_price: number | string;
  quantity: number;
  line_total: number | string;
};

export type PaymentMethodRow = {
  id: string;
  name: string;
  bank_name: string | null;
  account_name: string | null;
  account_number: string | null;
  qr_image_path: string | null;
  instructions: string | null;
  is_active: boolean;
  position: number;
  created_at: string;
};

export type ProfileRow = {
  id: string;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  created_at: string;
};

type PembayaranManagerProps = {
  initialPayments: PaymentRow[];
  initialOrders: OrderRow[];
  initialOrderItems: OrderItemRow[];
  initialPaymentMethods: PaymentMethodRow[];
  initialProfiles: ProfileRow[];
  initialError: string | null;
};

type PaymentStatusFilter =
  | "all"
  | "waiting_verification"
  | "approved"
  | "rejected";

// ======================================================
// HELPERS
// ======================================================

function formatMoney(
  value: number | string,
  currency = "IDR"
) {
  const amount = Number(value) || 0;

  const safeCurrency = /^[A-Z]{3}$/.test(currency)
    ? currency
    : "IDR";

  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: safeCurrency,
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(value: string | null) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function shortId(value: string) {
  return value.slice(0, 8).toUpperCase();
}

function getInitial(name: string) {
  return name.trim().charAt(0).toUpperCase() || "M";
}

function getPaymentStatusLabel(status: string) {
  const labels: Record<string, string> = {
    waiting_verification: "Menunggu Verifikasi",
    approved: "Disetujui",
    rejected: "Ditolak",
  };

  return labels[status] ?? status;
}

function getPaymentStatusStyle(status: string) {
  switch (status) {
    case "approved":
      return "bg-emerald-50 text-emerald-700 ring-emerald-100";

    case "waiting_verification":
      return "bg-amber-50 text-amber-700 ring-amber-100";

    case "rejected":
      return "bg-rose-50 text-rose-700 ring-rose-100";

    default:
      return "bg-slate-100 text-slate-600 ring-slate-200";
  }
}

function getProofUrl(path: string | null) {
  if (!path) return null;

  try {
    const url = new URL(path);

    if (url.protocol === "https:" || url.protocol === "http:") {
      return url.toString();
    }
  } catch {
    return null;
  }

  return null;
}

// ======================================================
// STATUS BADGE
// ======================================================

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-3 py-1 text-[10px] font-semibold ring-1 ${getPaymentStatusStyle(
        status
      )}`}
    >
      {getPaymentStatusLabel(status)}
    </span>
  );
}

// ======================================================
// MAIN COMPONENT
// ======================================================

export default function PembayaranManager({
  initialPayments,
  initialOrders,
  initialOrderItems,
  initialPaymentMethods,
  initialProfiles,
  initialError,
}: PembayaranManagerProps) {
  const confirmDialog = useConfirmDialog();
  const router = useRouter();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<PaymentStatusFilter>("all");

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [dateFilterOpen, setDateFilterOpen] = useState(false);
  const datePopoverRef = useRef<HTMLDivElement | null>(null);

  const hasDateFilter = Boolean(dateFrom || dateTo);

  useEffect(() => {
    if (!dateFilterOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        datePopoverRef.current &&
        !datePopoverRef.current.contains(event.target as Node)
      ) {
        setDateFilterOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDateFilterOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [dateFilterOpen]);

  const [selectedPayment, setSelectedPayment] =
    useState<PaymentRow | null>(null);

  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectOpen, setRejectOpen] = useState(false);

  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(
    null
  );

  const [refreshing, startRefresh] = useTransition();

  // ----------------------------------------------------
  // DATABASE MAPS
  // ----------------------------------------------------

  const ordersById = useMemo(
    () =>
      new Map(
        initialOrders.map((order) => [order.id, order])
      ),
    [initialOrders]
  );

  const profilesById = useMemo(
    () =>
      new Map(
        initialProfiles.map((profile) => [
          profile.id,
          profile,
        ])
      ),
    [initialProfiles]
  );

  const methodsById = useMemo(
    () =>
      new Map(
        initialPaymentMethods.map((method) => [
          method.id,
          method,
        ])
      ),
    [initialPaymentMethods]
  );

  const itemsByOrder = useMemo(() => {
    const map = new Map<string, OrderItemRow[]>();

    for (const item of initialOrderItems) {
      const current = map.get(item.order_id) ?? [];

      current.push(item);
      map.set(item.order_id, current);
    }

    return map;
  }, [initialOrderItems]);

  // ----------------------------------------------------
  // STATISTICS
  // ----------------------------------------------------

  const statistics = useMemo(() => {
    const waiting = initialPayments.filter(
      (payment) => payment.status === "waiting_verification"
    );

    const approved = initialPayments.filter(
      (payment) => payment.status === "approved"
    );

    const rejected = initialPayments.filter(
      (payment) => payment.status === "rejected"
    );

    const approvedAmount = approved.reduce(
      (total, payment) => total + Number(payment.amount || 0),
      0
    );

    return {
      total: initialPayments.length,
      waiting: waiting.length,
      approved: approved.length,
      rejected: rejected.length,
      approvedAmount,
    };
  }, [initialPayments]);

  // ----------------------------------------------------
  // SEARCH & FILTER
  // ----------------------------------------------------

  const filteredPayments = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return initialPayments.filter((payment) => {
      const order = ordersById.get(payment.order_id);

      const profile = order
        ? profilesById.get(order.user_id)
        : undefined;

      const method = payment.payment_method_id
        ? methodsById.get(payment.payment_method_id)
        : undefined;

      const items = itemsByOrder.get(payment.order_id) ?? [];

      const searchContent = [
        payment.id,
        payment.proof_path ?? "",
        order?.invoice_number ?? "",
        order?.user_id ?? "",
        profile?.full_name ?? "",
        profile?.phone ?? "",
        method?.name ?? "",
        method?.bank_name ?? "",
        ...items.map((item) => item.course_title_snapshot),
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch =
        !keyword || searchContent.includes(keyword);

      const matchesStatus =
        statusFilter === "all" ||
        payment.status === statusFilter;

      const paymentDate = payment.created_at.slice(0, 10);

      const matchesFrom =
        !dateFrom || paymentDate >= dateFrom;

      const matchesTo =
        !dateTo || paymentDate <= dateTo;

      return (
        matchesSearch &&
        matchesStatus &&
        matchesFrom &&
        matchesTo
      );
    });
  }, [
    initialPayments,
    ordersById,
    profilesById,
    methodsById,
    itemsByOrder,
    search,
    statusFilter,
    dateFrom,
    dateTo,
  ]);

  // ----------------------------------------------------
  // SELECTED PAYMENT DETAILS
  // ----------------------------------------------------

  const selectedOrder = selectedPayment
    ? ordersById.get(selectedPayment.order_id)
    : undefined;

  const selectedProfile = selectedOrder
    ? profilesById.get(selectedOrder.user_id)
    : undefined;

  const selectedMethod = selectedPayment?.payment_method_id
    ? methodsById.get(selectedPayment.payment_method_id)
    : undefined;

  const selectedItems = selectedPayment
    ? itemsByOrder.get(selectedPayment.order_id) ?? []
    : [];

  const proofUrl = getProofUrl(
    selectedPayment?.proof_path ?? null
  );

  // ----------------------------------------------------
  // REFRESH
  // ----------------------------------------------------

  function handleRefresh() {
    startRefresh(() => {
      router.refresh();
    });
  }

  // ----------------------------------------------------
  // REVIEW PAYMENT
  // ----------------------------------------------------

  async function handleApprove() {
    if (!selectedPayment) return;

    const confirmed = await confirmDialog({
      title: "Setujui pembayaran?",
      message: "Pastikan nominal dan bukti pembayaran sudah sesuai sebelum menyetujui transaksi ini.",
      confirmLabel: "Setujui pembayaran",
      variant: "primary",
    });
    if (!confirmed) return;

    await submitReview("approve");
  }

  async function handleReject() {
    if (!rejectionReason.trim()) {
      setActionError("Alasan penolakan wajib diisi.");
      return;
    }

    await submitReview("reject");
  }

  async function submitReview(
    decision: "approve" | "reject"
  ) {
    if (!selectedPayment) return;

    setActionLoading(true);
    setActionError(null);

    try {
      const result = await reviewPayment({
        paymentId: selectedPayment.id,
        decision,
        reason: rejectionReason,
      });

      if (!result.success) {
        setActionError(result.message);
        return;
      }

      setSelectedPayment(null);
      setRejectOpen(false);
      setRejectionReason("");
      router.refresh();
    } catch {
      setActionError(
        "Terjadi kesalahan. Silakan coba kembali."
      );
    } finally {
      setActionLoading(false);
    }
  }

  function closeDetail() {
    if (actionLoading) return;

    setSelectedPayment(null);
    setRejectOpen(false);
    setRejectionReason("");
    setActionError(null);
  }

  // ====================================================
  // RENDER
  // ====================================================

  return (
    <div className="space-y-6">
      {/* ERROR */}

      {initialError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-800">
          <strong>Perhatian:</strong> Sebagian data tidak
          berhasil dimuat. {initialError}
        </div>
      )}

      {/* HERO CARD — APPROVED AMOUNT */}

      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#260047] via-[#371066] to-[#5b21b6] p-6 text-white shadow-[0_18px_45px_rgba(38,0,71,0.22)] sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-fuchsia-400/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 left-1/3 h-44 w-44 rounded-full bg-violet-300/15 blur-3xl"
        />

        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10px] font-semibold tracking-wide text-violet-100 backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]" />
              Total nominal pembayaran disetujui
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-white shadow-inner backdrop-blur-md">
                <Wallet size={22} />
              </div>

              <div className="min-w-0">
                <p className="break-words text-3xl font-extrabold tracking-tight tabular-nums text-white sm:text-4xl">
                  {formatMoney(statistics.approvedAmount)}
                </p>
                <p className="mt-1 text-[11px] text-violet-200/85">
                  Berdasarkan{" "}
                  <strong className="font-semibold text-white">
                    {statistics.approved.toLocaleString("id-ID")}
                  </strong>{" "}
                  pembayaran berstatus approved
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <div className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 backdrop-blur-md">
              <CheckCircle2 size={14} className="text-emerald-300" />
              <span className="text-[11px] font-medium text-violet-100">
                Disetujui
              </span>
              <span className="text-xs font-bold tabular-nums text-white">
                {statistics.approved.toLocaleString("id-ID")}
              </span>
            </div>

            <div className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 backdrop-blur-md">
              <Clock3 size={14} className="text-amber-300" />
              <span className="text-[11px] font-medium text-violet-100">
                Menunggu
              </span>
              <span className="text-xs font-bold tabular-nums text-white">
                {statistics.waiting.toLocaleString("id-ID")}
              </span>
            </div>

            <div className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 backdrop-blur-md">
              <XCircle size={14} className="text-rose-300" />
              <span className="text-[11px] font-medium text-violet-100">
                Ditolak
              </span>
              <span className="text-xs font-bold tabular-nums text-white">
                {statistics.rejected.toLocaleString("id-ID")}
              </span>
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              title="Perbarui data"
              aria-label="Perbarui data pembayaran"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20 disabled:opacity-60"
            >
              <RefreshCw
                size={15}
                className={refreshing ? "animate-spin" : ""}
              />
            </button>
          </div>
        </div>
      </section>

      {/* PAYMENT TABLE */}

      <section className="rounded-2xl border border-slate-100 bg-white shadow-sm">
        {/* PANEL HEADER */}

        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 xl:flex-row xl:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-700 text-white shadow-sm">
              <CreditCard size={19} />
            </div>

            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Daftar Pembayaran
              </h2>

              <p className="mt-1 text-[11px] text-slate-400">
                Kelola dan verifikasi pembayaran member.
              </p>
            </div>
          </div>

          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_40px] gap-2 sm:grid-cols-[minmax(0,1fr)_185px_40px] sm:items-center xl:w-[540px] xl:shrink-0">
            <div className="relative col-span-2 min-w-0 sm:col-span-1">
              <Search
                size={15}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-slate-400"
              />

              <input
                type="search"
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                aria-label="Cari invoice atau member"
                placeholder="Cari invoice, member..."
                className="h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-xs text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-violet-600 focus:bg-white focus:ring-2 focus:ring-violet-100"
                style={{ paddingLeft: 40 }}
              />
            </div>

            <div className="relative">
              <select
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(
                    event.target.value as PaymentStatusFilter
                  )
                }
                aria-label="Filter status pembayaran"
                className="h-10 w-full min-w-0 appearance-none rounded-xl border border-slate-200 bg-slate-50 px-3 pr-9 text-xs text-slate-700 outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-100"
                style={{ paddingRight: 36 }}
              >
                <option value="all">Semua Status</option>
                <option value="waiting_verification">
                  Menunggu Verifikasi
                </option>
                <option value="approved">Disetujui</option>
                <option value="rejected">Ditolak</option>
              </select>

              <ChevronDown
                size={14}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
            </div>

            {/* DATE FILTER ICON + POPOVER */}
            <div ref={datePopoverRef} className="relative">
              <button
                type="button"
                onClick={() => setDateFilterOpen((open) => !open)}
                aria-expanded={dateFilterOpen}
                aria-haspopup="dialog"
                title={
                  hasDateFilter
                    ? `Periode: ${dateFrom || "..."} s/d ${dateTo || "..."}`
                    : "Filter periode pembayaran"
                }
                aria-label="Filter periode pembayaran"
                className={`relative inline-flex h-10 w-full items-center justify-center rounded-xl border transition ${
                  hasDateFilter || dateFilterOpen
                    ? "border-violet-300 bg-violet-50 text-violet-800"
                    : "border-slate-200 bg-white text-[#260047] hover:bg-violet-50"
                }`}
              >
                <CalendarDays size={15} />
                {hasDateFilter && (
                  <span
                    aria-hidden="true"
                    className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-violet-600"
                  />
                )}
              </button>

              {dateFilterOpen && (
                <div
                  role="dialog"
                  aria-label="Filter periode pembayaran"
                  className="absolute right-0 z-50 mt-2 w-[min(90vw,300px)] rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_18px_45px_rgba(25,15,45,0.16)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-slate-800">
                        Periode pembayaran
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        Pilih rentang tanggal pembayaran.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDateFilterOpen(false)}
                      className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                      aria-label="Tutup filter periode"
                    >
                      <X size={14} />
                    </button>
                  </div>

                  <div className="mt-3 space-y-2.5">
                    <label className="block">
                      <span className="mb-1 block text-[10px] font-medium text-slate-500">
                        Dari tanggal
                      </span>
                      <input
                        type="date"
                        value={dateFrom}
                        max={dateTo || undefined}
                        onChange={(event) =>
                          setDateFrom(event.target.value)
                        }
                        className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-700 outline-none focus:border-violet-600 focus:bg-white"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-[10px] font-medium text-slate-500">
                        Sampai tanggal
                      </span>
                      <input
                        type="date"
                        value={dateTo}
                        min={dateFrom || undefined}
                        onChange={(event) =>
                          setDateTo(event.target.value)
                        }
                        className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-700 outline-none focus:border-violet-600 focus:bg-white"
                      />
                    </label>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      disabled={!hasDateFilter}
                      onClick={() => {
                        setDateFrom("");
                        setDateTo("");
                      }}
                      className="text-[11px] font-semibold text-slate-500 transition hover:text-violet-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Reset
                    </button>

                    <button
                      type="button"
                      onClick={() => setDateFilterOpen(false)}
                      className="rounded-lg bg-[#260047] px-3.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#3a0d63]"
                    >
                      Selesai
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* TABLE */}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left">
            <thead>
              <tr className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-4">Member</th>
                <th className="px-5 py-4">Metode</th>
                <th className="px-5 py-4">Tanggal</th>
                <th className="px-5 py-4">Nominal</th>
                <th className="px-5 py-4">Bukti</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4 text-right">Aksi</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredPayments.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-16 text-center"
                  >
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-50 text-violet-700">
                      <Wallet size={25} />
                    </div>

                    <h3 className="mt-4 text-sm font-semibold text-slate-700">
                      {initialPayments.length === 0
                        ? "Belum Ada Pembayaran"
                        : "Pembayaran Tidak Ditemukan"}
                    </h3>

                    <p className="mx-auto mt-2 max-w-sm text-xs leading-5 text-slate-400">
                      {initialPayments.length === 0
                        ? "Pembayaran member akan muncul otomatis di sini setelah mereka mengirimkan bukti pembayaran."
                        : "Coba ubah kata kunci pencarian atau filter yang digunakan."}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredPayments.map((payment) => {
                  const order = ordersById.get(
                    payment.order_id
                  );

                  const profile = order
                    ? profilesById.get(order.user_id)
                    : undefined;

                  const method = payment.payment_method_id
                    ? methodsById.get(payment.payment_method_id)
                    : undefined;

                  const memberName =
                    profile?.full_name?.trim() || "Member";

                  const paymentProofUrl = getProofUrl(
                    payment.proof_path
                  );

                  return (
                    <tr
                      key={payment.id}
                      className="transition hover:bg-violet-50/30"
                    >
                      {/* MEMBER */}

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-700 text-[11px] font-bold text-white">
                            {getInitial(memberName)}
                          </div>

                          <div className="min-w-0">
                            <p className="max-w-[170px] truncate text-xs font-bold text-slate-800">
                              {memberName}
                            </p>

                            <p className="mt-0.5 text-[10px] text-slate-400">
                              ID: {order ? shortId(order.user_id) : "—"}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* METHOD */}

                      <td className="px-5 py-4">
                        <p className="text-xs font-semibold text-slate-700">
                          {method?.name ?? "Metode tidak tersedia"}
                        </p>

                        {method?.bank_name && (
                          <p className="mt-1 text-[10px] text-slate-400">
                            {method.bank_name}
                          </p>
                        )}
                      </td>

                      {/* DATE */}

                      <td className="whitespace-nowrap px-5 py-4 text-[11px] text-slate-500">
                        {formatDate(payment.created_at)}
                      </td>

                      {/* AMOUNT */}

                      <td className="whitespace-nowrap px-5 py-4">
                        <p className="text-xs font-bold text-slate-800">
                          {formatMoney(
                            payment.amount,
                            order?.currency ?? "IDR"
                          )}
                        </p>
                      </td>

                      {/* PROOF */}

                      <td className="px-5 py-4">
                        {paymentProofUrl ? (
                          <a
                            href={paymentProofUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-800 hover:text-violet-950"
                          >
                            <Eye size={14} />
                            Lihat Bukti
                          </a>
                        ) : payment.proof_path ? (
                          <span className="text-[10px] text-slate-400">
                            Path tersimpan
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">
                            Belum tersedia
                          </span>
                        )}
                      </td>

                      {/* STATUS */}

                      <td className="px-5 py-4">
                        <StatusBadge status={payment.status} />
                      </td>

                      {/* ACTION */}

                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedPayment(payment)
                          }
                          className="inline-flex h-9 items-center gap-2 rounded-lg bg-violet-700 px-3 text-[11px] font-semibold text-white shadow-sm transition hover:bg-violet-800"
                        >
                          <Eye size={13} />
                          Detail
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* TABLE FOOTER */}

        <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-4">
          <p className="text-[10px] text-slate-400">
            Menampilkan {filteredPayments.length} dari{" "}
            {initialPayments.length} pembayaran.
          </p>
        </div>
      </section>

      {/* PAYMENT DETAIL MODAL */}

      {selectedPayment && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-sm sm:p-6"
          onClick={closeDetail}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Detail pembayaran"
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            {/* MODAL HEADER */}

            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-violet-800">
                  Payment Verification
                </p>

                <h2 className="mt-1 text-base font-bold text-slate-900">
                  Detail Pembayaran
                </h2>

                <p className="mt-1 text-[11px] text-slate-400">
                  {selectedOrder?.invoice_number ?? "Invoice tidak tersedia"}
                </p>
              </div>

              <button
                type="button"
                onClick={closeDetail}
                disabled={actionLoading}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition hover:bg-slate-200"
                aria-label="Tutup detail"
              >
                <X size={18} />
              </button>
            </div>

            {/* MODAL CONTENT */}

            <div className="space-y-5 overflow-y-auto p-5 sm:p-6">
              {/* STATUS */}

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-100 bg-violet-50/50 p-4">
                <div>
                  <p className="text-[10px] text-slate-500">
                    Status pembayaran
                  </p>

                  <div className="mt-2">
                    <StatusBadge status={selectedPayment.status} />
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-[10px] text-slate-500">
                    Nominal pembayaran
                  </p>

                  <p className="mt-1 text-lg font-bold text-violet-800">
                    {formatMoney(
                      selectedPayment.amount,
                      selectedOrder?.currency ?? "IDR"
                    )}
                  </p>
                </div>
              </div>

              {/* MEMBER */}

              <div>
                <div className="mb-3 flex items-center gap-2">
                  <UserRound
                    size={16}
                    className="text-violet-800"
                  />

                  <h3 className="text-xs font-bold text-slate-800">
                    Informasi Member
                  </h3>
                </div>

                <div className="rounded-xl border border-slate-100 p-4">
                  <p className="text-sm font-semibold text-slate-800">
                    {selectedProfile?.full_name?.trim() || "Member"}
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    {selectedProfile?.phone ||
                      "Nomor telepon tidak tersedia"}
                  </p>

                  <p className="mt-2 break-all text-[10px] text-slate-400">
                    User ID: {selectedOrder?.user_id ?? "—"}
                  </p>
                </div>
              </div>

              {/* ORDER */}

              <div>
                <div className="mb-3 flex items-center gap-2">
                  <FileText
                    size={16}
                    className="text-violet-800"
                  />

                  <h3 className="text-xs font-bold text-slate-800">
                    Informasi Pesanan
                  </h3>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-100">
                  <div className="flex justify-between gap-3 border-b border-slate-100 p-3">
                    <span className="text-xs text-slate-500">
                      Nomor Invoice
                    </span>

                    <span className="text-right text-xs font-semibold text-slate-800">
                      {selectedOrder?.invoice_number ?? "—"}
                    </span>
                  </div>

                  <div className="flex justify-between gap-3 border-b border-slate-100 p-3">
                    <span className="text-xs text-slate-500">
                      Tanggal Pesanan
                    </span>

                    <span className="text-right text-xs text-slate-700">
                      {selectedOrder
                        ? formatDate(selectedOrder.created_at)
                        : "—"}
                    </span>
                  </div>

                  <div className="flex justify-between gap-3 border-b border-slate-100 p-3">
                    <span className="text-xs text-slate-500">
                      Subtotal
                    </span>

                    <span className="text-xs text-slate-700">
                      {selectedOrder
                        ? formatMoney(
                            selectedOrder.subtotal,
                            selectedOrder.currency
                          )
                        : "—"}
                    </span>
                  </div>

                  <div className="flex justify-between gap-3 border-b border-slate-100 p-3">
                    <span className="text-xs text-slate-500">
                      Diskon
                    </span>

                    <span className="text-xs font-medium text-emerald-600">
                      {selectedOrder
                        ? `- ${formatMoney(
                            selectedOrder.discount,
                            selectedOrder.currency
                          )}`
                        : "—"}
                    </span>
                  </div>

                  <div className="flex justify-between gap-3 bg-slate-50 p-3">
                    <span className="text-xs font-bold text-slate-700">
                      Total Pesanan
                    </span>

                    <span className="text-sm font-bold text-violet-800">
                      {selectedOrder
                        ? formatMoney(
                            selectedOrder.total,
                            selectedOrder.currency
                          )
                        : "—"}
                    </span>
                  </div>
                </div>
              </div>

              {/* COURSE ITEMS */}

              <div>
                <div className="mb-3 flex items-center gap-2">
                  <BookOpen
                    size={16}
                    className="text-violet-800"
                  />

                  <h3 className="text-xs font-bold text-slate-800">
                    Rincian Kelas
                  </h3>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-100">
                  {selectedItems.length === 0 ? (
                    <p className="p-4 text-xs text-slate-400">
                      Tidak ada rincian kelas.
                    </p>
                  ) : (
                    selectedItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col justify-between gap-2 border-b border-slate-100 p-4 last:border-0 sm:flex-row sm:items-center"
                      >
                        <div>
                          <p className="text-xs font-semibold text-slate-800">
                            {item.course_title_snapshot}
                          </p>

                          <p className="mt-1 text-[10px] text-slate-400">
                            {item.quantity} x{" "}
                            {formatMoney(
                              item.unit_price,
                              selectedOrder?.currency ?? "IDR"
                            )}
                          </p>
                        </div>

                        <p className="text-xs font-bold text-slate-800">
                          {formatMoney(
                            item.line_total,
                            selectedOrder?.currency ?? "IDR"
                          )}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* PAYMENT METHOD */}

              <div>
                <div className="mb-3 flex items-center gap-2">
                  <CreditCard
                    size={16}
                    className="text-violet-800"
                  />

                  <h3 className="text-xs font-bold text-slate-800">
                    Metode Pembayaran
                  </h3>
                </div>

                <div className="rounded-xl border border-slate-100 p-4">
                  <p className="text-sm font-semibold text-slate-800">
                    {selectedMethod?.name ?? "Metode tidak tersedia"}
                  </p>

                  {selectedMethod?.bank_name && (
                    <p className="mt-2 text-xs text-slate-500">
                      Bank: {selectedMethod.bank_name}
                    </p>
                  )}

                  {selectedMethod?.account_name && (
                    <p className="mt-2 text-xs text-slate-500">
                      Atas nama: {selectedMethod.account_name}
                    </p>
                  )}

                  {selectedMethod?.account_number && (
                    <p className="mt-1 text-xs font-semibold text-slate-700">
                      Nomor rekening: {selectedMethod.account_number}
                    </p>
                  )}

                  {selectedMethod?.instructions && (
                    <p className="mt-3 whitespace-pre-line text-xs leading-5 text-slate-500">
                      {selectedMethod.instructions}
                    </p>
                  )}
                </div>
              </div>

              {/* PROOF OF PAYMENT */}

              <div>
                <div className="mb-3 flex items-center gap-2">
                  <Eye
                    size={16}
                    className="text-violet-800"
                  />

                  <h3 className="text-xs font-bold text-slate-800">
                    Bukti Pembayaran
                  </h3>
                </div>

                <div className="rounded-xl border border-slate-100 p-4">
                  {proofUrl ? (
                    <a
                      href={proofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-4 py-3 text-xs font-semibold text-white shadow-sm transition hover:bg-violet-800"
                    >
                      <Eye size={15} />
                      Buka Bukti Pembayaran
                    </a>
                  ) : selectedPayment.proof_path ? (
                    <>
                      <p className="break-all text-xs text-slate-600">
                        {selectedPayment.proof_path}
                      </p>

                      <p className="mt-2 text-[10px] leading-5 text-amber-700">
                        File tersimpan sebagai path storage.
                        Pratinjau memerlukan URL atau signed URL
                        dari bucket Supabase.
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-slate-400">
                      Member belum mengunggah bukti pembayaran.
                    </p>
                  )}

                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <p className="text-[10px] text-slate-400">
                      Waktu pembayaran
                    </p>

                    <p className="mt-1 text-xs text-slate-600">
                      {formatDate(selectedPayment.created_at)}
                    </p>
                  </div>
                </div>
              </div>

              {/* REJECTION REASON */}

              {selectedPayment.rejection_reason && (
                <div className="rounded-xl border border-rose-100 bg-rose-50 p-4">
                  <p className="text-xs font-bold text-rose-700">
                    Alasan Penolakan
                  </p>

                  <p className="mt-2 text-xs leading-5 text-rose-600">
                    {selectedPayment.rejection_reason}
                  </p>
                </div>
              )}

              {/* REVIEW INFORMATION */}

              {selectedPayment.reviewed_at && (
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-[10px] text-slate-400">
                    Diperiksa pada
                  </p>

                  <p className="mt-1 text-xs font-medium text-slate-700">
                    {formatDate(selectedPayment.reviewed_at)}
                  </p>
                </div>
              )}

              {/* REJECTION FORM */}

              {rejectOpen && (
                <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
                  <label
                    htmlFor="rejection-reason"
                    className="text-xs font-bold text-rose-800"
                  >
                    Alasan Penolakan
                  </label>

                  <textarea
                    id="rejection-reason"
                    value={rejectionReason}
                    onChange={(event) => {
                      setRejectionReason(event.target.value);
                      setActionError(null);
                    }}
                    rows={3}
                    placeholder="Contoh: Bukti transfer tidak sesuai dengan nominal pesanan."
                    className="mt-3 w-full resize-y rounded-xl border border-rose-200 bg-white p-3 text-xs text-slate-700 outline-none placeholder:text-slate-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
                  />

                  <p className="mt-2 text-[10px] text-rose-600">
                    Berikan alasan yang jelas agar member
                    mengetahui penyebab penolakan.
                  </p>
                </div>
              )}

              {/* ACTION ERROR */}

              {actionError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-700">
                  {actionError}
                </div>
              )}

              {/* REVIEW ACTIONS */}

              {selectedPayment.status === "waiting_verification" && (
                <div className="border-t border-slate-100 pt-4">
                  {!rejectOpen ? (
                    <div className="flex flex-col gap-3 sm:flex-row">
                      <button
                        type="button"
                        onClick={handleApprove}
                        disabled={actionLoading}
                        className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-violet-700 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <CheckCircle2 size={16} />
                        Setujui Pembayaran
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRejectOpen(true);
                          setActionError(null);
                        }}
                        disabled={actionLoading}
                        className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60"
                      >
                        <XCircle size={16} />
                        Tolak Pembayaran
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3 sm:flex-row">
                      <button
                        type="button"
                        onClick={handleReject}
                        disabled={actionLoading}
                        className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-60"
                      >
                        <XCircle size={16} />
                        {actionLoading
                          ? "Memproses..."
                          : "Konfirmasi Penolakan"}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRejectOpen(false);
                          setRejectionReason("");
                          setActionError(null);
                        }}
                        disabled={actionLoading}
                        className="h-11 rounded-xl border border-slate-200 bg-white px-5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                      >
                        Batal
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* MODAL FOOTER */}

              <div className="flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={closeDetail}
                  disabled={actionLoading}
                  className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60"
                >
                  Tutup Detail
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}