"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays } from "lucide-react";
import styles from "./project-schedule-calendar.module.css";

type ScheduleEvent = { id: string; title: string; description: string; event_date: string };
const months = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];

export default function ProjectScheduleCalendar({ startDate, targetDate, events }: { startDate: string | null; targetDate: string | null; events: ScheduleEvent[] }) {
  const initial = startDate ? new Date(`${startDate.slice(0,10)}T00:00:00`) : new Date();
  const [month, setMonth] = useState(new Date(initial.getFullYear(), initial.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const monthKey = `${month.getFullYear()}-${String(month.getMonth()+1).padStart(2,"0")}`;
  const startKey = startDate?.slice(0,10) ?? null;
  const targetKey = targetDate?.slice(0,10) ?? null;
  const eventMap = useMemo(() => {
    const map = new Map<string, ScheduleEvent[]>();
    events.forEach((event) => { const key = event.event_date.slice(0,10); map.set(key,[...(map.get(key)??[]),event]); });
    return map;
  },[events]);
  const firstDay = new Date(month.getFullYear(),month.getMonth(),1).getDay();
  const totalDays = new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
  const cells: Array<number|null> = [...Array(firstDay).fill(null),...Array.from({length:totalDays},(_,i)=>i+1)];
  while(cells.length%7)cells.push(null);
  const selectedEvents = selectedDate ? eventMap.get(selectedDate) ?? [] : [];
  const selectedLabel = selectedDate ? new Intl.DateTimeFormat("id-ID",{dateStyle:"full"}).format(new Date(`${selectedDate}T00:00:00`)) : "";

  return <div className={styles.wrap}>
    <div className={styles.head}><div><strong>{months[month.getMonth()]} {month.getFullYear()}</strong></div><div><button type="button" onClick={()=>{setMonth(m=>new Date(m.getFullYear(),m.getMonth()-1,1));setSelectedDate(null);}} aria-label="Bulan sebelumnya"><ArrowLeft size={15}/></button><button type="button" onClick={()=>{setMonth(m=>new Date(m.getFullYear(),m.getMonth()+1,1));setSelectedDate(null);}} aria-label="Bulan berikutnya"><ArrowRight size={15}/></button></div></div>
    <div className={styles.legend}><span><i className={styles.start}/ >Mulai</span><span><i className={styles.target}/>Target selesai</span><span><i className={styles.event}/>Agenda</span></div>
    <div className={styles.weekdays}>{["Min","Sen","Sel","Rab","Kam","Jum","Sab"].map(day=><span key={day}>{day}</span>)}</div>
    <div className={styles.grid}>{cells.map((day,index)=>{if(!day)return <span className={styles.blank} key={`blank-${index}`}/>;const key=`${monthKey}-${String(day).padStart(2,"0")}`;const hasStart=key===startKey;const hasTarget=key===targetKey;const hasEvents=(eventMap.get(key)?.length??0)>0;return <button type="button" key={key} onClick={()=>setSelectedDate(key)} className={`${styles.day} ${hasStart?styles.startDay:""} ${hasTarget?styles.targetDay:""} ${hasEvents?styles.eventDay:""} ${selectedDate===key?styles.selected:""}`}><strong>{day}</strong>{(hasStart||hasTarget||hasEvents)&&<span>{hasStart?"Mulai":hasTarget?"Target":"Agenda"}</span>}</button>})}</div>
    {selectedDate && <div className={styles.selectedPanel}><div><CalendarDays size={14}/><strong>{selectedLabel}</strong></div>{selectedEvents.length ? selectedEvents.map(event=><p key={event.id}><b>{event.title}</b>{event.description ? ` — ${event.description}` : ""}</p>) : <small>{selectedDate===startKey?"Tanggal mulai pengerjaan.":selectedDate===targetKey?"Target penyelesaian proyek.":"Tidak ada agenda proyek yang dicatat pada tanggal ini."}</small>}</div>}
  </div>;
}
