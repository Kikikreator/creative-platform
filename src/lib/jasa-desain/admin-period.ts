export type DesignPeriod = {
  key: string;
  label: string;
  from: string | null;
  to: string | null;
};

function currentJakartaMonth() {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 7);
}

export function getDesignPeriod(value?: string | null): DesignPeriod {
  if (value === "all") {
    return { key: "all", label: "Semua periode", from: null, to: null };
  }

  const key = value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
    ? value
    : currentJakartaMonth();

  const [year, month] = key.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1, 1) - 7 * 60 * 60 * 1000);
  const next = new Date(Date.UTC(year, month, 1) - 7 * 60 * 60 * 1000);
  const label = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date(Date.UTC(year, month - 1, 15, 12)));

  return {
    key,
    label,
    from: start.toISOString(),
    to: next.toISOString(),
  };
}

export function periodDateKey(value: string | null | undefined) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

export function sumMoney<T>(rows: T[], getter: (row: T) => unknown) {
  return rows.reduce((total, row) => total + Number(getter(row) ?? 0), 0);
}
