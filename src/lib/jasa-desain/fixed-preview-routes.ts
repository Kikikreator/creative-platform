// Dedicated fixed-preview module. Do not depend on the older dynamic target map.
export const DESIGN_ADMIN = "/jasa-desain/admin";
export type PreviewKind = "desainer" | "klien";

export function fixedPreviewTarget(kind: PreviewKind): "kiki" | "dummy" {
  return kind === "desainer" ? "kiki" : "dummy";
}

export function isPreviewId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function designPreviewPath(kind: PreviewKind) {
  return `${DESIGN_ADMIN}/preview/${kind}/${fixedPreviewTarget(kind)}`;
}

export function parseDesignPreviewPath(path: string) {
  const match = path.match(/^\/jasa-desain\/admin\/preview\/(desainer|klien)\/([^/]+)(?:\/(.*))?$/);
  if (!match) return null;
  const kind = match[1] as PreviewKind;
  if (match[2] !== fixedPreviewTarget(kind)) return null;
  return { kind, id: match[2], basePath: designPreviewPath(kind), section: match[3] || "" };
}
