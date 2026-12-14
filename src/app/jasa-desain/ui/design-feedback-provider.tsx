"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldCheck,
  X,
} from "lucide-react";

export type DesignNoticeOptions = {
  title: string;
  message: string;
  tone?: "success" | "error" | "info" | "warning";
  durationMs?: number;
};

export type DesignConfirmOptions = {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "primary" | "warning" | "danger";
};

type Notice = DesignNoticeOptions & { id: number };
type PendingConfirm = {
  options: DesignConfirmOptions;
  resolve: (confirmed: boolean) => void;
};

type DesignFeedbackContextValue = {
  confirm: (options: DesignConfirmOptions) => Promise<boolean>;
  notify: (options: DesignNoticeOptions) => void;
};

const DesignFeedbackContext =
  createContext<DesignFeedbackContextValue | null>(null);

function noticeIcon(tone: NonNullable<DesignNoticeOptions["tone"]>) {
  if (tone === "success") return CheckCircle2;
  if (tone === "error") return AlertCircle;
  if (tone === "warning") return AlertTriangle;
  return Info;
}

function noticeToneClass(tone: NonNullable<DesignNoticeOptions["tone"]>) {
  if (tone === "success") {
    return {
      icon: "bg-[#EAF7EA] text-[#087D17]",
      border: "border-[#CFE8D0]",
    };
  }
  if (tone === "error") {
    return {
      icon: "bg-[#FFF0EF] text-[#B42318]",
      border: "border-[#F3D1CE]",
    };
  }
  if (tone === "warning") {
    return {
      icon: "bg-[#FFF7E8] text-[#A66A0B]",
      border: "border-[#F0E0BD]",
    };
  }
  return {
    icon: "bg-[#EEF5FF] text-[#245FA8]",
    border: "border-[#D8E5F5]",
  };
}

export function DesignFeedbackProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const pendingRef = useRef<PendingConfirm | null>(null);
  const nextNoticeId = useRef(1);
  const timers = useRef(new Map<number, number>());
  const titleId = useId();
  const messageId = useId();

  const confirm = useCallback((options: DesignConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      pendingRef.current?.resolve(false);
      const next = { options, resolve };
      pendingRef.current = next;
      setPending(next);
    });
  }, []);

  const settleConfirm = useCallback((confirmed: boolean) => {
    const current = pendingRef.current;
    if (!current) return;
    pendingRef.current = null;
    setPending(null);
    current.resolve(confirmed);
  }, []);

  const dismissNotice = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
    setNotices((current) => current.filter((notice) => notice.id !== id));
  }, []);

  const notify = useCallback((options: DesignNoticeOptions) => {
    const id = nextNoticeId.current++;
    const duration = Math.max(1800, Math.min(options.durationMs ?? 4800, 12000));
    setNotices((current) => [...current, { ...options, id }]);
    const timer = window.setTimeout(() => {
      timers.current.delete(id);
      setNotices((current) => current.filter((notice) => notice.id !== id));
    }, duration);
    timers.current.set(id, timer);
  }, []);

  useEffect(() => {
    if (!pending) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        settleConfirm(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pending, settleConfirm]);

  useEffect(() => {
    return () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
      timers.current.clear();
      pendingRef.current?.resolve(false);
      pendingRef.current = null;
    };
  }, []);

  const confirmTone = pending?.options.tone ?? "primary";
  const ConfirmIcon =
    confirmTone === "primary" ? ShieldCheck : AlertTriangle;
  const confirmIconClass =
    confirmTone === "danger"
      ? "bg-[#FFF0EF] text-[#B42318]"
      : confirmTone === "warning"
        ? "bg-[#FFF7E8] text-[#A66A0B]"
        : "bg-[#EAF7EA] text-[#087D17]";
  const confirmButtonClass =
    confirmTone === "danger"
      ? "bg-[#B42318] hover:bg-[#941B13]"
      : confirmTone === "warning"
        ? "bg-[#A66A0B] hover:bg-[#875407]"
        : "bg-gradient-to-b from-[#17B522] to-[#005E06] hover:brightness-95";

  return (
    <DesignFeedbackContext.Provider value={{ confirm, notify }}>
      {children}

      <div
        className="jasa-design-feedback pointer-events-none fixed right-4 top-4 z-[520] flex w-[min(390px,calc(100vw-2rem))] flex-col gap-2"
        aria-live="polite"
        aria-relevant="additions removals"
      >
        {notices.map((notice) => {
          const tone = notice.tone ?? "info";
          const Icon = noticeIcon(tone);
          const toneClass = noticeToneClass(tone);
          return (
            <article
              key={notice.id}
              role={tone === "error" ? "alert" : "status"}
              className={`pointer-events-auto flex items-start gap-3 rounded-2xl border ${toneClass.border} bg-white p-4 shadow-[0_14px_40px_rgba(16,40,18,.14)]`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${toneClass.icon}`}
              >
                <Icon size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <strong className="block text-[12px] font-extrabold text-[#203024]">
                  {notice.title}
                </strong>
                <p className="mt-1 whitespace-pre-line text-[11px] leading-5 text-[#667367]">
                  {notice.message}
                </p>
              </div>
              <button
                type="button"
                onClick={() => dismissNotice(notice.id)}
                aria-label="Tutup pemberitahuan"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#899489] transition hover:bg-[#F2F6F2] hover:text-[#344536]"
              >
                <X size={15} />
              </button>
            </article>
          );
        })}
      </div>

      {pending && (
        <div
          className="jasa-design-feedback fixed inset-0 z-[510] flex items-center justify-center bg-[#102014]/50 p-4 backdrop-blur-[3px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) settleConfirm(false);
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={messageId}
            className="w-full max-w-md overflow-hidden rounded-[22px] border border-[#E2EBE2] bg-white shadow-[0_28px_90px_rgba(12,30,14,.28)]"
          >
            <div className="flex items-start gap-3 p-5 sm:p-6">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${confirmIconClass}`}
              >
                <ConfirmIcon size={20} />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <h2
                  id={titleId}
                  className="text-[15px] font-extrabold tracking-tight text-[#203024]"
                >
                  {pending.options.title}
                </h2>
                <p
                  id={messageId}
                  className="mt-2 whitespace-pre-line text-[12px] leading-6 text-[#667367]"
                >
                  {pending.options.message}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup konfirmasi"
                onClick={() => settleConfirm(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#899489] transition hover:bg-[#F2F6F2] hover:text-[#344536]"
              >
                <X size={17} />
              </button>
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-[#EAF0EA] bg-[#FAFCFA] p-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                autoFocus
                onClick={() => settleConfirm(false)}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-[#DDE7DD] bg-white px-4 text-[11px] font-bold text-[#5E6D60] transition hover:bg-[#F4F8F4]"
              >
                {pending.options.cancelLabel ?? "Batal"}
              </button>
              <button
                type="button"
                onClick={() => settleConfirm(true)}
                className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-[11px] font-extrabold text-white shadow-sm transition ${confirmButtonClass}`}
              >
                <ConfirmIcon size={14} />
                {pending.options.confirmLabel ?? "Ya, lanjutkan"}
              </button>
            </div>
          </section>
        </div>
      )}
    </DesignFeedbackContext.Provider>
  );
}

export function useDesignFeedback() {
  const value = useContext(DesignFeedbackContext);
  if (!value) {
    throw new Error(
      "useDesignFeedback harus digunakan di dalam DesignFeedbackProvider.",
    );
  }
  return value;
}
