"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, LoaderCircle, X } from "lucide-react";
import styles from "./availability-calendar-modal.module.css";

type AvailabilityState = "not_set" | "closed" | "full" | "limited" | "available";

type CalendarDay = {
  work_date: string;
  total_slots: number;
  booked_slots: number;
  available_slots: number;
  availability_state: AvailabilityState;
};

const monthNames = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const weekdays = [
  { label: "Min", iso: 7 },
  { label: "Sen", iso: 1 },
  { label: "Sel", iso: 2 },
  { label: "Rab", iso: 3 },
  { label: "Kam", iso: 4 },
  { label: "Jum", iso: 5 },
  { label: "Sab", iso: 6 },
];

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getStatusLabel(state: AvailabilityState, availableSlots: number, isWorkingDay: boolean) {
  if (!isWorkingDay || state === "closed") return "Libur";
  if (state === "available") return `${availableSlots} slot`;
  if (state === "limited") return "Terbatas";
  if (state === "full") return "Penuh";
  return "Belum diatur";
}

function getStatusClass(state: AvailabilityState, isWorkingDay: boolean) {
  if (!isWorkingDay || state === "closed") return styles.closed;
  return styles[state];
}

export default function AvailabilityCalendarModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [month, setMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const [days, setDays] = useState<CalendarDay[]>([]);
  const [workWeekdays, setWorkWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);

  const monthKey = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
  const todayKey = dateKey(new Date());
  const dayMap = useMemo(() => new Map(days.map((day) => [day.work_date, day])), [days]);

  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  while (cells.length % 7) cells.push(null);

  const canGoPrevious = new Date(month.getFullYear(), month.getMonth(), 1)
    > new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  useEffect(() => {
    if (!isOpen) return;

    const controller = new AbortController();
    setLoading(true);
    setError("");

    fetch(`/api/jasa-desain/calendar?month=${monthKey}&view=availability`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Jadwal belum dapat dimuat.");
        setDays(Array.isArray(payload.days) ? payload.days : []);
        setWorkWeekdays(
          Array.isArray(payload.workWeekdays) && payload.workWeekdays.length
            ? payload.workWeekdays
            : [1, 2, 3, 4, 5],
        );
      })
      .catch((loadError: unknown) => {
        if (loadError instanceof Error && loadError.name === "AbortError") return;
        setError(loadError instanceof Error ? loadError.message : "Jadwal belum dapat dimuat.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [isOpen, monthKey, retry]);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
        return;
      }

      if (event.key === "Tab") {
        const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
        );
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      triggerRef.current?.focus();
    };
  }, [isOpen]);

  function changeMonth(nextMonth: Date) {
    setMonth(new Date(nextMonth.getFullYear(), nextMonth.getMonth(), 1));
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        onClick={() => setIsOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
      >
        <CalendarDays size={17} />
        <span>Lihat kalender ketersediaan</span>
        <ChevronRight size={16} className={styles.triggerArrow} />
      </button>

      {isOpen && (
        <div
          className={styles.overlay}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsOpen(false);
          }}
        >
          <section
            ref={dialogRef}
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="availability-calendar-title"
          >
            <header className={styles.dialogHeader}>
              <div className={styles.dialogTitle}>
                <span className={styles.titleIcon}><CalendarDays size={19} /></span>
                <div>
                  <h2 id="availability-calendar-title">Ketersediaan jadwal</h2>
                  <p>{monthNames[month.getMonth()]} {month.getFullYear()}</p>
                </div>
              </div>
              <div className={styles.headerActions}>
                <div className={styles.monthControls}>
                  <button
                    type="button"
                    disabled={!canGoPrevious}
                    onClick={() => changeMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
                    aria-label="Bulan sebelumnya"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => changeMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
                    aria-label="Bulan berikutnya"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
                <button ref={closeRef} type="button" className={styles.closeButton} onClick={() => setIsOpen(false)} aria-label="Tutup kalender">
                  <X size={19} />
                </button>
              </div>
            </header>

            <div className={styles.legend} aria-label="Keterangan status jadwal">
              <span><i className={styles.availableDot} /> Tersedia</span>
              <span><i className={styles.limitedDot} /> Terbatas</span>
              <span><i className={styles.fullDot} /> Penuh</span>
              <span><i className={styles.closedDot} /> Libur</span>
            </div>

            {loading ? (
              <div className={styles.loading}><LoaderCircle size={21} /> Memuat jadwal</div>
            ) : error ? (
              <div className={styles.errorState} role="alert">
                <span>{error}</span>
                <button type="button" onClick={() => setRetry((value) => value + 1)}>Coba lagi</button>
              </div>
            ) : (
              <>
                <div className={styles.weekdays}>
                  {weekdays.map((day) => (
                    <span className={!workWeekdays.includes(day.iso) ? styles.weekdayOff : ""} key={day.iso}>{day.label}</span>
                  ))}
                </div>
                <div className={styles.daysGrid}>
                  {cells.map((day, index) => {
                    if (!day) return <div className={styles.emptyCell} key={`empty-${index}`} aria-hidden="true" />;

                    const key = `${monthKey}-${String(day).padStart(2, "0")}`;
                    const record = dayMap.get(key);
                    const isoDay = new Date(month.getFullYear(), month.getMonth(), day).getDay() || 7;
                    const isWorkingDay = workWeekdays.includes(isoDay);
                    const isPast = key < todayKey;
                    const state = record?.availability_state ?? "not_set";
                    const status = getStatusLabel(state, record?.available_slots ?? 0, isWorkingDay);

                    return (
                      <div
                        key={key}
                        role="group"
                        className={`${styles.dayCell} ${getStatusClass(state, isWorkingDay)} ${isPast ? styles.pastDay : ""}`}
                        aria-label={`${key}: ${isPast ? "Tanggal telah lewat" : status}`}
                      >
                        <strong>{day}</strong>
                        {!isPast && <span className={styles.dayStatus}>{status}</span>}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
