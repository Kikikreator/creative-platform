import type { Profile, Program, WorkTask, WorkEvent, WorkNotification } from "./types";

export const profiles: Profile[] = [
  { id: "p-director", name: "Rahmat Hidayat", title: "Direktur Yayasan", role: "director", unit: "Seluruh Yayasan", initials: "RH" },
  { id: "p-coordinator", name: "Nadia Putri", title: "Koordinator Urusan Administrasi", role: "coordinator", unit: "Kantor Yayasan", initials: "NP" },
  { id: "p-staff", name: "Aulia Rahman", title: "Staf Administrasi", role: "staff", unit: "Kantor Yayasan", initials: "AR" },
  { id: "p-staff2", name: "Fikri Ramadhan", title: "Staf Operasional", role: "staff", unit: "SD Adzkia", initials: "FR" },
  { id: "p-coordinator2", name: "Siti Rahma", title: "Koordinator Urusan Akademik", role: "coordinator", unit: "SMP Adzkia", initials: "SR" }
];

export const initialPrograms: Program[] = [
  { id: "PRG-001", name: "Digitalisasi Administrasi dan Arsip", unit: "Kantor Yayasan", owner: "Nadia Putri", period: "November 2026", target: 100, progress: 78, status: "Berjalan", description: "Penataan dokumen dan arsip kerja ke dalam sistem digital yang mudah ditelusuri." },
  { id: "PRG-002", name: "Peningkatan Mutu Layanan Sekolah", unit: "SD Adzkia", owner: "Fikri Ramadhan", period: "November 2026", target: 12, progress: 66, status: "Berjalan", description: "Penyempurnaan alur layanan administrasi dan komunikasi dengan orang tua." },
  { id: "PRG-003", name: "Evaluasi Program Akademik", unit: "SMP Adzkia", owner: "Siti Rahma", period: "November 2026", target: 8, progress: 92, status: "Perlu perhatian", description: "Evaluasi pelaksanaan program akademik dan tindak lanjut hasil evaluasi." },
  { id: "PRG-004", name: "Penguatan Budaya Kerja Kolaboratif", unit: "Seluruh Yayasan", owner: "Rahmat Hidayat", period: "Oktober–Desember 2026", target: 4, progress: 54, status: "Berjalan", description: "Mendorong koordinasi lintas unit, dokumentasi keputusan, dan budaya kerja kolaboratif." },
  { id: "PRG-005", name: "Penyusunan Laporan Kinerja Semester", unit: "Kantor Yayasan", owner: "Nadia Putri", period: "November 2026", target: 1, progress: 100, status: "Selesai", description: "Konsolidasi laporan kinerja semester dari unit terkait." }
];

export const initialTasks: WorkTask[] = [
  { id: "TSK-1024", title: "Memverifikasi dokumen pengadaan bulan November", description: "Periksa kelengkapan nota, berita acara, dan dokumen pendukung pengadaan.", assigneeId: "p-staff", assigneeName: "Aulia Rahman", unit: "Kantor Yayasan", programId: "PRG-001", dueDate: "2026-11-18", status: "Sedang dikerjakan", progress: 65, priority: "Tinggi", createdBy: "Nadia Putri", category: "Administrasi", updatedAt: "Hari ini, 09.15" },
  { id: "TSK-1025", title: "Memperbarui daftar inventaris kantor", description: "Cocokkan daftar inventaris dengan kondisi barang dan lokasi penyimpanan.", assigneeId: "p-staff", assigneeName: "Aulia Rahman", unit: "Kantor Yayasan", programId: "PRG-001", dueDate: "2026-11-18", status: "Belum dimulai", progress: 0, priority: "Sedang", createdBy: "Nadia Putri", category: "Inventaris", updatedAt: "Kemarin, 15.30" },
  { id: "TSK-1026", title: "Menyusun rekap surat masuk dan keluar", description: "Rekap surat masuk dan keluar untuk periode 1–15 November 2026.", assigneeId: "p-staff", assigneeName: "Aulia Rahman", unit: "Kantor Yayasan", programId: "PRG-001", dueDate: "2026-11-19", status: "Menunggu verifikasi", progress: 100, priority: "Tinggi", createdBy: "Nadia Putri", category: "Persuratan", updatedAt: "Hari ini, 08.45", evidence: "rekap-surat-november.xlsx" },
  { id: "TSK-1027", title: "Mengunggah SOP layanan administrasi", description: "Unggah SOP terbaru dan pastikan versi dokumen telah sesuai.", assigneeId: "p-staff", assigneeName: "Aulia Rahman", unit: "Kantor Yayasan", programId: "PRG-001", dueDate: "2026-11-20", status: "Sedang dikerjakan", progress: 40, priority: "Rendah", createdBy: "Nadia Putri", category: "Dokumentasi", updatedAt: "Hari ini, 10.05" },
  { id: "TSK-1028", title: "Menyiapkan bahan rapat koordinasi unit", description: "Kompilasi agenda, catatan tindak lanjut, dan kebutuhan rapat.", assigneeId: "p-coordinator", assigneeName: "Nadia Putri", unit: "Kantor Yayasan", programId: "PRG-004", dueDate: "2026-11-19", status: "Sedang dikerjakan", progress: 75, priority: "Tinggi", createdBy: "Rahmat Hidayat", category: "Koordinasi", updatedAt: "Hari ini, 09.30" },
  { id: "TSK-1029", title: "Memeriksa laporan inventaris unit", description: "Tinjau kelengkapan laporan inventaris dari unit sekolah.", assigneeId: "p-coordinator", assigneeName: "Nadia Putri", unit: "Kantor Yayasan", programId: "PRG-001", dueDate: "2026-11-17", status: "Terkendala", progress: 45, priority: "Mendesak", createdBy: "Rahmat Hidayat", category: "Monitoring", updatedAt: "Kemarin, 14.20", blocker: "Menunggu data inventaris dari salah satu unit." },
  { id: "TSK-1030", title: "Menyelesaikan rekap kehadiran kegiatan", description: "Konsolidasikan daftar hadir dan dokumentasi kegiatan sekolah.", assigneeId: "p-staff2", assigneeName: "Fikri Ramadhan", unit: "SD Adzkia", programId: "PRG-002", dueDate: "2026-11-18", status: "Selesai", progress: 100, priority: "Sedang", createdBy: "Fikri Ramadhan", category: "Layanan", updatedAt: "Hari ini, 08.20", evidence: "rekap-kehadiran.pdf" },
  { id: "TSK-1031", title: "Menyusun instrumen evaluasi pembelajaran", description: "Siapkan instrumen evaluasi dan lembar rekap hasil.", assigneeId: "p-coordinator2", assigneeName: "Siti Rahma", unit: "SMP Adzkia", programId: "PRG-003", dueDate: "2026-11-20", status: "Sedang dikerjakan", progress: 80, priority: "Tinggi", createdBy: "Rahmat Hidayat", category: "Akademik", updatedAt: "Hari ini, 07.50" },
  { id: "TSK-1032", title: "Menindaklanjuti hasil rapat wali kelas", description: "Catat tindak lanjut dan distribusikan kepada wali kelas terkait.", assigneeId: "p-coordinator2", assigneeName: "Siti Rahma", unit: "SMP Adzkia", programId: "PRG-003", dueDate: "2026-11-17", status: "Perlu revisi", progress: 70, priority: "Sedang", createdBy: "Rahmat Hidayat", category: "Koordinasi", updatedAt: "Kemarin, 13.10" }
];

export const initialEvents: WorkEvent[] = [
  { id: "EV-01", title: "Rapat Koordinasi Yayasan", date: "2026-11-18", time: "13.30–15.00", unit: "Seluruh Yayasan", type: "Rapat", owner: "Direktur" },
  { id: "EV-02", title: "Verifikasi Dokumen Administrasi", date: "2026-11-18", time: "09.00–11.00", unit: "Kantor Yayasan", type: "Deadline", owner: "Nadia Putri" },
  { id: "EV-03", title: "Evaluasi Program Akademik", date: "2026-11-20", time: "10.00–11.30", unit: "SMP Adzkia", type: "Evaluasi", owner: "Siti Rahma" },
  { id: "EV-04", title: "Pengumpulan Laporan Unit", date: "2026-11-24", time: "08.00–16.00", unit: "Seluruh Unit", type: "Deadline", owner: "Koorsan Unit" },
  { id: "EV-05", title: "Review Kinerja Bulanan", date: "2026-11-27", time: "13.00–15.00", unit: "Seluruh Yayasan", type: "Rapat", owner: "Direktur" }
];

export const initialNotifications: WorkNotification[] = [
  { id: "N-01", title: "Tugas baru diberikan", detail: "Memperbarui daftar inventaris kantor · oleh Nadia Putri", time: "10 menit lalu", read: false, type: "task", userId: "p-staff" },
  { id: "N-02", title: "Deadline mendekat", detail: "Verifikasi dokumen pengadaan harus selesai hari ini.", time: "1 jam lalu", read: false, type: "approval", userId: "p-staff" },
  { id: "N-03", title: "Agenda baru", detail: "Rapat Koordinasi Yayasan · 13.30 WIB", time: "2 jam lalu", read: true, type: "event", userId: "p-coordinator" },
  { id: "N-04", title: "Pembaruan sistem", detail: "Ringkasan pekerjaan mingguan telah tersedia.", time: "Kemarin", read: true, type: "system", userId: "p-director" }
];

export const documents = [
  { id: "DOC-01", name: "SOP Administrasi Umum.pdf", category: "SOP", unit: "Kantor Yayasan", updated: "12 Nov 2026", size: "1,8 MB" },
  { id: "DOC-02", name: "Template Laporan Bulanan.xlsx", category: "Template", unit: "Seluruh Yayasan", updated: "10 Nov 2026", size: "420 KB" },
  { id: "DOC-03", name: "Program Kerja Yayasan 2026.pdf", category: "Program Kerja", unit: "Seluruh Yayasan", updated: "03 Nov 2026", size: "2,4 MB" },
  { id: "DOC-04", name: "Formulir Permohonan Barang.docx", category: "Formulir", unit: "Kantor Yayasan", updated: "01 Nov 2026", size: "180 KB" }
];
