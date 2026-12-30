// Preserve deep links to Jasa Desain admin after the main login.
// Reject external URLs, alternate origins and normalized paths outside admin.
export function designAdminDestination(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  try {
    const base = "https://internal.invalid";
    const url = new URL(value, base);
    if (url.origin !== base || !/^\/jasa-desain\/admin(?:\/|$)/.test(url.pathname)) return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}
