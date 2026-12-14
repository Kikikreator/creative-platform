import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { DesignerProject } from "./designer-data";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 46;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const GREEN = rgb(0.02, 0.37, 0.02);
const DARK = rgb(0.10, 0.16, 0.11);
const MUTED = rgb(0.37, 0.44, 0.38);
const LIGHT = rgb(0.94, 0.97, 0.94);
const LINE = rgb(0.85, 0.90, 0.85);
const PAGE_BOTTOM = 58;
const PRIVATE_KEY = /(?:^|_)(?:phone|whatsapp|mobile|email|contact|address|domisili|customer_city|customer_name|client_name|project_code|invoice|kode_proyek)(?:$|_)/i;

function cleanText(value: unknown): string {
  let text: string;
  if (value === null || value === undefined || value === "") text = "-";
  else if (typeof value === "object") text = JSON.stringify(value, null, 2);
  else text = String(value);

  return text
    .normalize("NFKC")
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u00a0/g, " ")
    .replace(/[^\x20-\xff\n]/g, " ")
    .replace(/\r/g, "")
    .trim();
}

function safeFilename(value: string) {
  return cleanText(value).replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "Brief";
}

function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([key]) => !PRIVATE_KEY.test(key))
        .map(([key, item]) => [key, sanitizeValue(item)]),
    );
  }
  return value;
}

function briefEntries(project: DesignerProject) {
  return Object.entries(project.brief ?? {})
    .filter(([key, value]) => !PRIVATE_KEY.test(key) && value !== null && value !== undefined && value !== "")
    .map(([key, value]) => [key, sanitizeValue(value)] as const);
}

function fieldLabel(key: string) {
  const labels: Record<string, string> = {
    platform: "Platform",
    content_type: "Jenis konten",
    content_theme: "Tema konten",
    content: "Materi / isi desain",
    visual_style: "Gaya visual",
    visual_style_custom: "Keterangan gaya visual",
    brand_colors: "Warna brand",
    brand_color: "Warna brand",
    reference_links: "Tautan referensi",
    additional_notes: "Catatan tambahan",
    preferred_completion_date: "Target selesai yang diminta",
    event_name: "Nama acara",
    event_type: "Jenis acara",
    event_date: "Tanggal acara",
    event_location: "Lokasi acara",
    brand_name: "Nama brand",
    industry: "Bidang usaha",
    brand_personality: "Karakter brand",
    products: "Produk yang ditampilkan",
    product_name: "Nama produk",
    packaging_type: "Jenis kemasan",
    product_details: "Detail produk",
    mandatory_info: "Informasi wajib",
    format: "Format desain",
    size: "Ukuran desain",
    media_type: "Jenis media",
    hosts: "Nama penyelenggara",
  };
  return labels[key] ?? key.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function valueText(value: unknown) {
  if (value === null || value === undefined || value === "") return "-";
  if (Array.isArray(value)) return value.map((item) => typeof item === "object" ? JSON.stringify(item) : String(item)).join("\n");
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  return String(value);
}

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const result: string[] = [];
  for (const paragraph of cleanText(text).split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      result.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= width) {
        line = candidate;
        continue;
      }
      if (line) result.push(line);
      if (font.widthOfTextAtSize(word, size) <= width) {
        line = word;
      } else {
        let chunk = "";
        for (const character of word) {
          const next = chunk + character;
          if (chunk && font.widthOfTextAtSize(next, size) > width) {
            result.push(chunk);
            chunk = character;
          } else chunk = next;
        }
        line = chunk;
      }
    }
    if (line) result.push(line);
  }
  return result.length ? result : ["-"];
}

function formatDate(value: string | null) {
  if (!value) return "Belum ditentukan";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(date);
}

export async function downloadDesignerBriefPdf(project: DesignerProject) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Brief Desain - ${project.customer_name} - ${project.service_name_snapshot}`);
  pdf.setAuthor("Kiki Kreator - Jasa Desain");
  pdf.setSubject(`Brief ${project.service_name_snapshot}`);
  pdf.setCreator("Kiki Kreator Workspace Desainer");

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page: PDFPage = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let cursor = 0;
  let pageNumber = 0;

  const drawPageHeader = () => {
    if (pageNumber > 0) page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    pageNumber += 1;
    page.drawText("KIKI KREATOR", { x: MARGIN, y: PAGE_HEIGHT - 42, size: 9, font: bold, color: GREEN });
    page.drawText("BRIEF PROYEK DESAIN", { x: MARGIN, y: PAGE_HEIGHT - 66, size: 19, font: bold, color: DARK });
    page.drawText(`${cleanText(project.customer_name)}  |  ${cleanText(project.service_name_snapshot)}`, {
      x: MARGIN, y: PAGE_HEIGHT - 85, size: 9, font: regular, color: MUTED,
    });
    page.drawLine({ start: { x: MARGIN, y: PAGE_HEIGHT - 101 }, end: { x: PAGE_WIDTH - MARGIN, y: PAGE_HEIGHT - 101 }, color: GREEN, thickness: 1.3 });
    cursor = 122;
  };

  const ensureSpace = (height: number) => {
    if (cursor + height > PAGE_HEIGHT - PAGE_BOTTOM) drawPageHeader();
  };

  const section = (title: string) => {
    ensureSpace(34);
    page.drawRectangle({
      x: MARGIN,
      y: PAGE_HEIGHT - cursor - 23,
      width: CONTENT_WIDTH,
      height: 23,
      color: LIGHT,
      borderColor: LINE,
      borderWidth: 0.55,
    });
    page.drawText(cleanText(title).toUpperCase(), {
      x: MARGIN + 10,
      y: PAGE_HEIGHT - cursor - 15,
      size: 8,
      font: bold,
      color: GREEN,
    });
    cursor += 33;
  };

  const field = (label: string, value: unknown) => {
    const lines = wrap(valueText(value), regular, 9, CONTENT_WIDTH - 16);
    ensureSpace(18 + Math.min(lines.length, 1) * 13 + 8);
    page.drawText(cleanText(label), { x: MARGIN + 5, y: PAGE_HEIGHT - cursor - 9, size: 8, font: bold, color: DARK });
    cursor += 15;

    for (let index = 0; index < lines.length; index += 1) {
      if (cursor + 14 > PAGE_HEIGHT - PAGE_BOTTOM) drawPageHeader();
      page.drawText(lines[index], { x: MARGIN + 5, y: PAGE_HEIGHT - cursor - 9, size: 9, font: regular, color: MUTED });
      cursor += 13;
    }
    cursor += 8;
  };

  drawPageHeader();
  section("Informasi klien");
  field("Nama lengkap", project.customer_name);

  section("Informasi pekerjaan");
  field("Jenis desain", project.service_name_snapshot);
  field("Paket", project.package_name_snapshot);
  field("Output yang dipesan", project.output_summary_snapshot || "Belum ditentukan");
  field("Tanggal mulai", formatDate(project.start_date));
  field("Target selesai", formatDate(project.target_completion_date));
  field("Status pekerjaan", project.status.replaceAll("_", " "));
  field("Progres", `${project.progress_percent}%`);

  section("Brief kebutuhan desain");
  const entries = briefEntries(project);
  if (!entries.length) field("Rincian brief", "Belum ada rincian brief yang tersimpan.");
  entries.forEach(([key, value]) => field(fieldLabel(key), value));

  if (project.revisions.length) {
    section("Catatan revisi");
    project.revisions.forEach((revision) => {
      field(`Revisi ${revision.revision_number} · ${revision.status.replaceAll("_", " ")}`, revision.description);
    });
  }

  ensureSpace(30);
  page.drawLine({ start: { x: MARGIN, y: PAGE_HEIGHT - cursor }, end: { x: PAGE_WIDTH - MARGIN, y: PAGE_HEIGHT - cursor }, color: LINE, thickness: 0.7 });
  cursor += 14;
  page.drawText("Dokumen internal pengerjaan Kiki Kreator. Informasi pribadi klien selain nama lengkap tidak dicantumkan.", {
    x: MARGIN,
    y: PAGE_HEIGHT - cursor - 8,
    size: 7,
    font: regular,
    color: MUTED,
  });

  const bytes = await pdf.save();
  const blob = new Blob([new Uint8Array(bytes).buffer as ArrayBuffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `Brief-${safeFilename(project.customer_name)}-${safeFilename(project.service_name_snapshot)}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
