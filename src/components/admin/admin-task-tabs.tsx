import Link from "next/link";
import { ClipboardCheck, ClipboardList } from "lucide-react";
import { ADMIN_TASKS_PATH, ADMIN_TASK_REVIEW_PATH, type AdminTaskTab } from "./admin-config";

const tabs = [
  { value: "tasks", label: "Daftar Tugas", href: ADMIN_TASKS_PATH, icon: ClipboardList },
  { value: "review", label: "Pemeriksaan Tugas", href: ADMIN_TASK_REVIEW_PATH, icon: ClipboardCheck },
] as const;

export default function AdminTaskTabs({ active }: { active: AdminTaskTab }) {
  return (
    <nav
      aria-label="Tab Manajemen Tugas"
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 8,
        padding: 6,
        border: "1px solid #E9E4EB",
        borderRadius: 12,
        background: "#fff",
      }}
    >
      {tabs.map(({ value, label, href, icon: Icon }) => {
        const selected = active === value;
        return (
          <Link
            key={value}
            href={href}
            aria-current={selected ? "page" : undefined}
            className="transition-colors hover:bg-[#F7F5F8]"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              whiteSpace: "nowrap",
              gap: 8,
              minHeight: 40,
              padding: "0 16px",
              borderRadius: 8,
              backgroundColor: selected ? "#260047" : undefined,
              color: selected ? "#fff" : "#716B78",
              fontSize: 14,
              fontWeight: 600,
              lineHeight: "20px",
              textDecoration: "none",
            }}
          >
            <Icon size={17} aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
