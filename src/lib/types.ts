export type Role = "director" | "coordinator" | "staff";
export type TaskStatus = "Belum dimulai" | "Sedang dikerjakan" | "Menunggu verifikasi" | "Perlu revisi" | "Selesai" | "Terkendala";
export type Priority = "Rendah" | "Sedang" | "Tinggi" | "Mendesak";

export type Profile = {
  id: string;
  name: string;
  title: string;
  role: Role;
  unit: string;
  initials: string;
};

export type WorkTask = {
  id: string;
  title: string;
  description: string;
  assigneeId: string;
  assigneeName: string;
  unit: string;
  programId: string;
  dueDate: string;
  status: TaskStatus;
  progress: number;
  priority: Priority;
  createdBy: string;
  category: string;
  updatedAt: string;
  evidence?: string;
  blocker?: string;
};

export type Program = {
  id: string;
  name: string;
  unit: string;
  owner: string;
  period: string;
  target: number;
  progress: number;
  status: "Berjalan" | "Perencanaan" | "Selesai" | "Perlu perhatian";
  description: string;
};

export type WorkEvent = {
  id: string;
  title: string;
  date: string;
  time: string;
  unit: string;
  type: string;
  owner: string;
};

export type WorkNotification = {
  id: string;
  title: string;
  detail: string;
  time: string;
  read: boolean;
  type: "task" | "event" | "approval" | "system";
  userId?: string;
};
