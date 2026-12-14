import { createHash, randomBytes } from "node:crypto";

// v2 avoids ambiguous duplicate cookies left by the legacy /jasa-desain-scoped session.
export const DESIGN_PROJECT_SESSION_COOKIE = "kiki_design_project_session_v2";
export const DESIGN_PROJECT_SESSION_COOKIE_LEGACY = "kiki_design_project_session";

export function normalizeWhatsApp(value: string) {
  let digits = String(value ?? "").replace(/\D/g, "");
  // Accept common Indonesian input formats: 08..., 8..., +62..., and 0062...
  if (digits.startsWith("0062")) digits = digits.slice(2);
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  if (digits.startsWith("62")) return digits;
  return digits;
}

export function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function createProjectSessionToken() {
  return randomBytes(32).toString("base64url");
}

export function getClientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "unknown";
}

export function validIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
