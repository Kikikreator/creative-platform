"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import type { DesignerProject } from "./designer-data";
import styles from "./designer-calendar.module.css";

const weekdayLabels = [
  { label: "Sen", iso: 1 }, { label: "Sel", iso: 2 }, { label: "Rab", iso: 3 },
  { label: "Kam", iso: 4 }, { label: "Jum", iso: 5 }, { label: "Sab", iso: 6 }, { label: "Min", iso: 7 },
];
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function formatDate(value: string | null) {
  if (!value) return "Belum ditentukan";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(date);
}

export default function DesignerCalendar({
  projects,
  workWeekdays,
  selectedMonth,
  basePath = "/jasa-desain/desainer",
}: {
  projects: DesignerProject[];
  workWeekdays: number[];
  selectedMonth: string;
  basePath?: string;
}) {
  const router = useRouter();
  const initialMonth = selectedMonth === "all" ? new Date() : new Date(`${selectedMonth}-01T00:00:00`);
  const [month, setMonth] = useState(() => new Date(initialMonth.getFullYear(), initialMonth.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date(initialMonth.getFullYear(), initialMonth.getMonth(), 1)));

  useEffect(() => {
    const next = selectedMonth === "all" ? new Date() : new Date(`${selectedMonth}-01T00:00:00`);
    if (Number.isNaN(next.getTime())) return;
    const first = new Date(next.getFullYear(), next.getMonth(), 1);
    setMonth(first);
    setSelectedDate(dateKey(first));
  }, [selectedMonth]);

  const scheduledProjects = useMemo(() => projects.filter((project) => project.status !== "completed"), [projects]);
  const activeProjectCount = scheduledProjects.length;
  const monthTitle = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(month);
  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const total = Math.ceil((offset + days) / 7) * 7;
    return Array.from({ length: total }, (_, index) => {
      const day = index - offset + 1;
      return day > 0 && day <= days ? day : null;
    });
  }, [month]);

  const projectsOnDate = (key: string) => scheduledProjects.filter((project) => {
    const start = project.start_date?.slice(0, 10) ?? project.target_completion_date?.slice(0, 10);
    const end = project.target_completion_date?.slice(0, 10) ?? project.start_date?.slice(0, 10);
    return Boolean(start && end && key >= start && key <= end);
  });
  const selectedProjects = projectsOnDate(selectedDate);

  function changeMonth(offset: number) {
    const next = new Date(month.getFullYear(), month.getMonth() + offset, 1);
    setMonth(next);
    setSelectedDate(dateKey(next));
    const monthKey = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
    router.replace(`${basePath}/kalender?bulan=${monthKey}`, { scroll: false });
  }

  return (
    <main className={styles.page}>
      <header className={styles.heading}>
        <div>
          <span className={styles.kicker}>WORKSPACE DESAINER</span>
          <h1>Kalender pekerjaan</h1>
          <p>Kalender menampilkan nama klien pada tanggal proyek. Buka brief dari rincian tanggal untuk melihat seluruh kebutuhan desain.</p>
        </div>
        <span className={styles.total}><CalendarDays size={15} /> {activeProjectCount} proyek aktif</span>
      </header>

      <section className={styles.calendarPanel} aria-label="Kalender kerja desainer">
        <div className={styles.calendarTop}>
          <div>
            <span className={styles.kicker}>JADWAL TIM</span>
            <h2>{monthTitle}</h2>
            <p>Sabtu dan Minggu ditandai merah apabila bukan hari operasional.</p>
          </div>
          <div className={styles.calendarNav}>
            <button type="button" aria-label="Bulan sebelumnya" onClick={() => changeMonth(-1)}><ChevronLeft size={17} /></button>
            <strong>{monthTitle}</strong>
            <button type="button" aria-label="Bulan berikutnya" onClick={() => changeMonth(1)}><ChevronRight size={17} /></button>
          </div>
        </div>

        <div className={styles.weekdayRow}>
          {weekdayLabels.map((day) => (
            <span className={`${styles.weekday} ${!workWeekdays.includes(day.iso) ? styles.weekdayOff : ""}`} key={day.iso}>{day.label}</span>
          ))}
        </div>

        <div className={styles.calendarGrid}>
          {cells.map((day, index) => {
            if (!day) return <span className={styles.calendarBlank} key={`blank-${index}`} />;
            const date = new Date(month.getFullYear(), month.getMonth(), day);
            const key = dateKey(date);
            const isoDay = date.getDay() === 0 ? 7 : date.getDay();
            const dayProjects = projectsOnDate(key);
            const selected = selectedDate === key;
            const offDay = !workWeekdays.includes(isoDay);
            return (
              <button
                type="button"
                key={key}
                className={`${styles.calendarDay} ${offDay ? styles.calendarDayOff : ""} ${dayProjects.length ? styles.calendarDayHasWork : ""} ${selected ? styles.calendarDaySelected : ""}`}
                onClick={() => setSelectedDate(key)}
                aria-pressed={selected}
                aria-label={`${day} ${monthTitle}${dayProjects.length ? `, ${dayProjects.length} proyek` : ""}`}
              >
                <span className={styles.dayNumber}>{day}</span>
                {dayProjects.slice(0, 2).map((project) => (
                  <span className={styles.dayClient} key={project.id}>{project.customer_name}</span>
                ))}
                {dayProjects.length > 2 && <span className={styles.dayMore}>+{dayProjects.length - 2} proyek</span>}
              </button>
            );
          })}
        </div>

        <div className={styles.agenda}>
          <div className={styles.agendaHeading}>
            <div><span className={styles.kicker}>RINCIAN TANGGAL</span><h3>{formatDate(selectedDate)}</h3></div>
            <span>{selectedProjects.length} proyek</span>
          </div>
          {selectedProjects.length ? selectedProjects.map((project) => (
            <article className={styles.agendaCard} key={project.id}>
              <span className={styles.agendaMarker} />
              <div className={styles.agendaContent}>
                <strong>{project.customer_name}</strong>
                <p>{project.service_name_snapshot} · {project.package_name_snapshot}</p>
              </div>
              <Link className={styles.briefLink} href={`${basePath}?brief=${encodeURIComponent(project.id)}&bulan=all`}>
                Lihat brief
              </Link>
            </article>
          )) : <div className={styles.empty}>Tidak ada proyek yang dijadwalkan pada tanggal ini.</div>}
        </div>
      </section>
    </main>
  );
}
