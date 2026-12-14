"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ClipboardList,
  Info,
} from "lucide-react";
import styles from "./public-calendar.module.css";

type CalendarDay = {
  work_date: string;
  total_slots: number;
  booked_slots: number;
  available_slots: number;
  availability_state: "not_set" | "closed" | "full" | "limited" | "available";
};

type PublicScheduledProject = {
  customer_name: string;
  service_name: string;
  designer_name: string;
  estimated_days: number;
  start_date: string;
  target_completion_date: string;
  status_label: string;
};

type CalendarTab = "calendar" | "queue";

const monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const weekdays = [
  { label: "Min", iso: 7 }, { label: "Sen", iso: 1 }, { label: "Sel", iso: 2 },
  { label: "Rab", iso: 3 }, { label: "Kam", iso: 4 }, { label: "Jum", iso: 5 }, { label: "Sab", iso: 6 },
];

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatLongDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date);
}

function formatShortDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function formatDateRange(start: string, end: string) {
  if (start === end) return formatShortDate(start);
  return `${formatShortDate(start)} – ${formatShortDate(end)}`;
}

function stateLabel(state: CalendarDay["availability_state"]) {
  if (state === "available") return "Tersedia";
  if (state === "limited") return "Terbatas";
  if (state === "full") return "Penuh";
  if (state === "closed") return "Libur";
  return "Kapasitas belum diatur";
}

function visibleStateLabel(state: CalendarDay["availability_state"], availableSlots?: number) {
  if (state === "available") return `${availableSlots ?? 0} slot`;
  if (state === "limited") return "Terbatas";
  if (state === "full") return "Penuh";
  if (state === "closed") return "Libur";
  return "";
}

function clientToneClass(name: string) {
  const hash = Array.from(name.toLocaleLowerCase("id-ID")).reduce(
    (total, character) => (total * 31 + character.charCodeAt(0)) >>> 0,
    7,
  );
  const tones = [styles.clientTone0, styles.clientTone1, styles.clientTone2, styles.clientTone3, styles.clientTone4, styles.clientTone5];
  return tones[hash % tones.length];
}

function queueTimingLabel(project: PublicScheduledProject, todayKey: string) {
  if (project.start_date > todayKey) return "Akan dimulai";
  if (project.target_completion_date < todayKey) return "Melewati target";
  return "Sedang berjalan";
}

function queueTimingTone(project: PublicScheduledProject, todayKey: string) {
  if (project.start_date > todayKey) return styles.queueTimingUpcoming;
  if (project.target_completion_date < todayKey) return styles.queueTimingLate;
  return styles.queueTimingActive;
}

export default function PublicDesignCalendar() {
  const [month, setMonth] = useState(() => {
    const date = new Date();
    return new Date(date.getFullYear(), date.getMonth(), 1);
  });
  const [tab, setTab] = useState<CalendarTab>("calendar");
  const [days, setDays] = useState<CalendarDay[]>([]);
  const [projects, setProjects] = useState<PublicScheduledProject[]>([]);
  const [workWeekdays, setWorkWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [selectedDate, setSelectedDate] = useState(() => localDateKey(new Date()));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scheduleError, setScheduleError] = useState("");

  const monthKey = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
  const todayKey = localDateKey(new Date());

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setScheduleError("");
    try {
      const response = await fetch(`/api/jasa-desain/calendar?month=${monthKey}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Jadwal tidak dapat dimuat.");
      setDays(payload.days ?? []);
      setProjects(payload.projects ?? []);
      setWorkWeekdays(Array.isArray(payload.workWeekdays) && payload.workWeekdays.length ? payload.workWeekdays : [1, 2, 3, 4, 5]);
      setScheduleError(payload.scheduleError ? "Sebagian rincian proyek belum dapat dimuat." : "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Jadwal tidak dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, [monthKey]);

  useEffect(() => { void load(); }, [load]);

  const dayMap = useMemo(() => new Map(days.map((day) => [day.work_date, day])), [days]);
  const queueProjects = useMemo(
    () => [...projects].sort((a, b) => a.start_date.localeCompare(b.start_date) || a.customer_name.localeCompare(b.customer_name, "id")),
    [projects],
  );
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(firstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)];
  while (cells.length % 7) cells.push(null);
  const canGoPrevious = new Date(month.getFullYear(), month.getMonth(), 1) > new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  const selectedDay = selectedDate ? dayMap.get(selectedDate) ?? null : null;
  const selectedProjects = projects.filter((project) => selectedDate >= project.start_date && selectedDate <= project.target_completion_date);
  const hasSelectedCapacity = Boolean(selectedDay && selectedDay.availability_state !== "not_set");
  const hasSelectedDetails = hasSelectedCapacity || selectedProjects.length > 0 || Boolean(scheduleError);

  function changeMonth(nextMonth: Date) {
    setMonth(nextMonth);
    setSelectedDate(localDateKey(nextMonth));
  }

  return (
    <div className={styles.page}>
      <div className={styles.heading}>
        <div>
          <span className={styles.kicker}>JADWAL PEMESANAN</span>
          <h1>Kalender ketersediaan</h1>
          <p>Periksa jadwal pengerjaan dan antrean desain yang telah disetujui untuk ditampilkan kepada publik.</p>
        </div>
        <Link href="/jasa-desain/layanan" className={styles.back}><ArrowLeft size={15} /> Pilih layanan</Link>
      </div>

      <div className={styles.viewTabs} role="tablist" aria-label="Tampilan jadwal desain">
        <button type="button" role="tab" aria-selected={tab === "calendar"} className={tab === "calendar" ? styles.viewTabActive : ""} onClick={() => setTab("calendar")}>
          <CalendarDays size={15} /> Kalender
        </button>
        <button type="button" role="tab" aria-selected={tab === "queue"} className={tab === "queue" ? styles.viewTabActive : ""} onClick={() => setTab("queue")}>
          <ClipboardList size={15} /> Daftar antrean <span>{loading ? "—" : queueProjects.length}</span>
        </button>
      </div>

      <section className={styles.calendarCard}>
        <div className={styles.calendarHead}>
          <div>
            <strong>{monthNames[month.getMonth()]} {month.getFullYear()}</strong>
            <span>{tab === "calendar" ? "Kapasitas dan proyek terjadwal" : "Urut berdasarkan tanggal mulai paling awal"}</span>
          </div>
          <div className={styles.monthControls}>
            <button type="button" disabled={!canGoPrevious} onClick={() => changeMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Bulan sebelumnya"><ArrowLeft size={17} /></button>
            <button type="button" onClick={() => changeMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Bulan berikutnya"><ArrowRight size={17} /></button>
          </div>
        </div>

        {loading ? (
          <div className={styles.loading}><CalendarDays size={22} /> Memuat jadwal...</div>
        ) : error ? (
          <div className={styles.loading}>{error}<button type="button" onClick={() => void load()}>Coba lagi</button></div>
        ) : tab === "calendar" ? (
          <>
            <div className={styles.legend}>
              <span><i className={styles.availableLegend} /> Tersedia</span>
              <span><i className={styles.limitedLegend} /> Terbatas</span>
              <span><i className={styles.fullLegend} /> Penuh</span>
              <span><i className={styles.closedLegend} /> Libur</span>
            </div>

            <div className={styles.weekdays}>{weekdays.map((day) => <span className={!workWeekdays.includes(day.iso) ? styles.weekdayOff : ""} key={day.iso}>{day.label}</span>)}</div>
            <div className={styles.daysGrid}>
              {cells.map((day, index) => {
                if (!day) return <div className={styles.emptyCell} key={`empty-${index}`} />;
                const key = `${monthKey}-${String(day).padStart(2, "0")}`;
                const record = dayMap.get(key);
                const state = record?.availability_state ?? "not_set";
                const isPast = key < todayKey;
                const isSelected = selectedDate === key;
                const isoDay = new Date(month.getFullYear(), month.getMonth(), day).getDay() || 7;
                const offDay = !workWeekdays.includes(isoDay);
                const dayProjects = projects.filter((project) => key >= project.start_date && key <= project.target_completion_date);
                const stateText = isPast ? "" : visibleStateLabel(state, record?.available_slots);
                return (
                  <button type="button" key={key} disabled={isPast} aria-pressed={isSelected} aria-label={`${formatLongDate(key)}: ${stateLabel(state)}${dayProjects.length ? `, ${dayProjects.length} proyek` : ""}`} onClick={() => setSelectedDate(key)} className={`${styles.dayButton} ${styles[state]} ${offDay ? styles.nonWorkingDay : ""} ${isSelected ? styles.selectedDay : ""} ${isPast ? styles.pastDay : ""}`}>
                    <strong>{day}</strong>
                    {stateText && <span className={styles.dayStatus}>{stateText}</span>}
                    {dayProjects.map((project, projectIndex) => <small className={`${styles.dayProjectName} ${clientToneClass(project.customer_name)}`} key={`${project.customer_name}-${project.start_date}-${projectIndex}`} title={`${project.customer_name} · ${project.service_name}`}>{project.customer_name}</small>)}
                  </button>
                );
              })}
            </div>

            {selectedDate && hasSelectedDetails && (
              <div className={styles.selectedDetails}>
                <div className={styles.selectedTitle}><span className={styles.selectedIcon}><CalendarDays size={18} /></span><div><strong>{formatLongDate(selectedDate)}</strong><span>Rincian jadwal</span></div></div>
                {selectedDay && selectedDay.availability_state !== "not_set" && (
                  <div className={styles.selectedStats}>
                    <div><span>Status</span><strong>{stateLabel(selectedDay.availability_state)}</strong></div>
                    <div><span>Slot tersedia</span><strong>{selectedDay.available_slots} dari {selectedDay.total_slots}</strong></div>
                    <div><span>Slot terpakai</span><strong>{selectedDay.booked_slots}</strong></div>
                  </div>
                )}
                {scheduleError && <p className={styles.scheduleError}>{scheduleError}</p>}
                {selectedProjects.length > 0 && (
                  <div className={styles.scheduleSection}>
                    <div className={styles.scheduleHeading}><strong>Proyek terjadwal</strong><span>{selectedProjects.length} proyek</span></div>
                    <div className={styles.scheduleList}>{selectedProjects.map((project, index) => <article className={styles.scheduleItem} key={`${project.customer_name}-${project.start_date}-${index}`}>
                      <strong className={`${styles.clientBadge} ${clientToneClass(project.customer_name)}`}>{project.customer_name}</strong>
                      <span>{project.service_name}</span>
                      <small>Desainer: {project.designer_name}</small>
                    </article>)}</div>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            {scheduleError && <p className={styles.scheduleError}>{scheduleError}</p>}
            {queueProjects.length ? (
              <div className={styles.queueTableWrap}>
                <table className={styles.queueTable}>
                  <thead>
                    <tr>
                      <th>No.</th>
                      <th>Tanggal</th>
                      <th>Nama klien</th>
                      <th>Jenis desain</th>
                      <th>Status pekerjaan</th>
                      <th>Status jadwal</th>
                      <th>Desainer</th>
                    </tr>
                  </thead>
                  <tbody>
                    {queueProjects.map((project, index) => (
                      <tr key={`${project.customer_name}-${project.start_date}-${index}`}>
                        <td className={styles.queueNumber}>{index + 1}</td>
                        <td className={styles.queueDate}>{formatDateRange(project.start_date, project.target_completion_date)}</td>
                        <td><strong className={styles.queueClient}>{project.customer_name}</strong></td>
                        <td className={styles.queueService}>{project.service_name}</td>
                        <td><span className={styles.queueStatus}>{project.status_label}</span></td>
                        <td><span className={`${styles.queueStatus} ${queueTimingTone(project, todayKey)}`}>{queueTimingLabel(project, todayKey)}</span></td>
                        <td className={styles.queueDesigner}>{project.designer_name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className={styles.queueEmpty}>
                <ClipboardList size={25} />
                <strong>Belum ada antrean desain pada periode ini</strong>
                <span>Proyek yang menyetujui publikasi jadwal akan muncul di daftar ini.</span>
              </div>
            )}
          </>
        )}

        <div className={styles.calendarNote}><Info size={14} /><span>Nama klien, jenis desain, dan nama desainer ditampilkan sesuai persetujuan publikasi pada formulir pemesanan.</span></div>
      </section>
    </div>
  );
}
