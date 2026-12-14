import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

type InvoiceRecord = {
  id: string;
  invoice_number: string;
  invoice_type: string;
  description: string | null;
  amount: number;
  status: string;
  due_date: string | null;
  created_at: string;
};

type ProjectRecord = {
  id: string;
  project_code: string;
  customer_name: string;
  whatsapp_number: string;
  customer_email: string | null;
  business_name: string | null;
  service_name_snapshot: string;
  package_name_snapshot: string;
  output_summary_snapshot: string;
  brief?: Record<string, unknown> | null;
  total_amount: number;
  dp_percentage: number;
  dp_amount: number;
  final_amount: number;
  amount_paid: number;
  created_at: string;
  start_date: string | null;
  target_completion_date: string | null;
};

export type DesignInvoicePdfData = {
  invoice: InvoiceRecord;
  project: ProjectRecord;
};

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 46;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const BRAND = rgb(0.02, 0.37, 0.02);
const DARK = rgb(0.11, 0.17, 0.12);
const MUTED = rgb(0.39, 0.45, 0.40);
const LIGHT = rgb(0.94, 0.97, 0.94);
const LINE = rgb(0.86, 0.90, 0.86);
const WHITE = rgb(1, 1, 1);

function safeText(value: unknown) {
  return String(value ?? "-")
    .normalize("NFKC")
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u00a0/g, " ")
    .replace(/[^\x20-\xff]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatIDR(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(Number(value)) ? Number(value) : 0).replace(/\u00a0/g, " ");
}

function formatDate(value: string | null | undefined) {
  if (!value) return "-";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`)
    : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function invoiceTypeLabel(type: string) {
  const labels: Record<string, string> = {
    dp: "INVOICE UANG MUKA (DP)",
    full: "INVOICE PEMBAYARAN PENUH",
    final: "INVOICE PELUNASAN",
    revision: "INVOICE REVISI",
    additional: "INVOICE TAMBAHAN",
  };
  return labels[type] ?? "INVOICE JASA DESAIN";
}

function invoiceStatusLabel(status: string) {
  const labels: Record<string, string> = {
    unpaid: "Belum dibayar",
    proof_submitted: "Menunggu verifikasi pembayaran",
    paid: "Lunas",
    rejected: "Bukti pembayaran ditolak",
    void: "Dibatalkan",
  };
  return labels[status] ?? safeText(status);
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number) {
  const words = safeText(text).split(" ").filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !line) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function safeFilenamePart(value: string) {
  return safeText(value).replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "Invoice";
}

export function designInvoicePdfFilename(invoice: InvoiceRecord, project: ProjectRecord) {
  const type = invoice.invoice_type === "dp" ? "DP" : invoice.invoice_type === "full" ? "FULL" : invoice.invoice_type.toUpperCase();
  return `Invoice_${type}_${safeFilenamePart(project.project_code)}.pdf`;
}

export async function buildDesignInvoicePdf({ invoice, project }: DesignInvoicePdfData) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${invoiceTypeLabel(invoice.invoice_type)} ${invoice.invoice_number}`);
  pdf.setAuthor("Kiki Kreator - Jasa Desain");
  pdf.setSubject(`Invoice ${invoice.invoice_number} untuk proyek ${project.project_code}`);
  pdf.setCreator("Kiki Kreator");

  const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const drawText = (text: string, x: number, top: number, size: number, font: PDFFont = regular, color = DARK) => {
    page.drawText(safeText(text), { x, y: PAGE_HEIGHT - top - size, size, font, color });
  };
  const drawRight = (text: string, right: number, top: number, size: number, font: PDFFont = regular, color = DARK) => {
    const clean = safeText(text);
    drawText(clean, right - font.widthOfTextAtSize(clean, size), top, size, font, color);
  };
  const drawWrapped = (text: string, x: number, top: number, maxWidth: number, size: number, font: PDFFont = regular, color = MUTED, maxLines = 4) => {
    const lines = wrapText(text, font, size, maxWidth).slice(0, maxLines);
    lines.forEach((line, index) => drawText(line, x, top + index * (size + 4), size, font, color));
    return top + lines.length * (size + 4);
  };
  const drawLine = (top: number, color = LINE, thickness = 0.8) => {
    page.drawLine({ start: { x: MARGIN, y: PAGE_HEIGHT - top }, end: { x: PAGE_WIDTH - MARGIN, y: PAGE_HEIGHT - top }, thickness, color });
  };
  const drawRect = (x: number, top: number, width: number, height: number, color: typeof LIGHT, borderColor?: typeof LINE) => {
    page.drawRectangle({
      x,
      y: PAGE_HEIGHT - top - height,
      width,
      height,
      color,
      ...(borderColor ? { borderColor, borderWidth: 0.7 } : {}),
    });
  };

  // Brand and invoice identity.
  try {
    const logoBytes = await readFile(join(process.cwd(), "public", "logo_brand.png"));
    const logo = await pdf.embedPng(new Uint8Array(logoBytes));
    page.drawImage(logo, { x: MARGIN, y: PAGE_HEIGHT - 42 - 48, width: 48, height: 48 });
  } catch {
    drawRect(MARGIN, 42, 48, 48, LIGHT, LINE);
    drawText("KK", MARGIN + 12, 57, 16, bold, BRAND);
  }
  drawText("Kiki Kreator", MARGIN + 59, 48, 17, bold, DARK);
  drawText("Jasa Desain", MARGIN + 59, 70, 10, regular, MUTED);
  drawRight(invoiceTypeLabel(invoice.invoice_type), PAGE_WIDTH - MARGIN, 44, 14, bold, BRAND);
  drawRight(invoice.invoice_number, PAGE_WIDTH - MARGIN, 67, 9, bold, DARK);
  drawRight(`Tanggal terbit: ${formatDate(invoice.created_at)}`, PAGE_WIDTH - MARGIN, 84, 8, regular, MUTED);
  drawRight(`Jatuh tempo: ${formatDate(invoice.due_date)}`, PAGE_WIDTH - MARGIN, 98, 8, regular, MUTED);
  drawLine(119, BRAND, 1.4);

  // Issuer and recipient.
  drawText("DITERBITKAN OLEH", MARGIN, 139, 8, bold, BRAND);
  drawText("Kiki Kreator", MARGIN, 157, 11, bold, DARK);
  drawText("Jasa Desain", MARGIN, 174, 9, regular, MUTED);

  const rightColumn = 314;
  drawText("DITAGIHKAN KEPADA", rightColumn, 139, 8, bold, BRAND);
  drawWrapped(project.customer_name, rightColumn, 157, 225, 11, bold, DARK, 2);
  let recipientTop = 176;
  if (project.business_name) {
    recipientTop = drawWrapped(project.business_name, rightColumn, recipientTop, 225, 9, regular, MUTED, 2) + 2;
  }
  recipientTop = drawWrapped(`WhatsApp: ${project.whatsapp_number}`, rightColumn, recipientTop, 225, 8, regular, MUTED, 1) + 2;
  if (project.customer_email) drawWrapped(`Email: ${project.customer_email}`, rightColumn, recipientTop, 225, 8, regular, MUTED, 1);

  // Project identifiers.
  drawRect(MARGIN, 230, CONTENT_WIDTH, 48, LIGHT);
  drawText("KODE PROYEK", MARGIN + 13, 240, 7, bold, MUTED);
  drawText(project.project_code, MARGIN + 13, 253, 10, bold, BRAND);
  drawText("LAYANAN", 250, 240, 7, bold, MUTED);
  drawWrapped(project.service_name_snapshot, 250, 253, 125, 9, bold, DARK, 2);
  drawText("PAKET", 410, 240, 7, bold, MUTED);
  drawWrapped(project.package_name_snapshot, 410, 253, 90, 8, regular, DARK, 2);

  // Invoice line item.
  drawRect(MARGIN, 296, CONTENT_WIDTH, 25, BRAND);
  drawText("RINCIAN TAGIHAN", MARGIN + 12, 304, 8, bold, WHITE);
  drawRight("JUMLAH", PAGE_WIDTH - MARGIN - 12, 304, 8, bold, WHITE);

  const lineItem = ["dp", "full", "final"].includes(invoice.invoice_type)
    ? project.output_summary_snapshot || "Layanan jasa desain sesuai rincian pesanan."
    : invoice.description || project.output_summary_snapshot || "Layanan jasa desain sesuai rincian pesanan.";
  drawRect(MARGIN, 332, CONTENT_WIDTH, 58, LIGHT);
  const lineItemEnd = drawWrapped(lineItem, MARGIN + 12, 346, 320, 10, bold, BRAND, 3);
  drawRight(formatIDR(invoice.amount), PAGE_WIDTH - MARGIN - 12, 347, 11, bold, DARK);
  drawLine(Math.max(405, lineItemEnd + 13));

  // Payment summary.
  const summaryTop = Math.max(426, lineItemEnd + 28);
  const summaryX = 300;
  const summaryWidth = PAGE_WIDTH - MARGIN - summaryX;
  const summaryRows: Array<[string, string, boolean]> = invoice.invoice_type === "full"
    ? [
      ["Total nilai proyek", formatIDR(project.total_amount), false],
      ["Skema pembayaran", "Pembayaran penuh 100%", false],
      ["Sudah dibayar", formatIDR(project.amount_paid), false],
      ["Tagihan invoice ini", formatIDR(invoice.amount), true],
      ["Sisa tagihan proyek", formatIDR(Math.max(Number(project.total_amount) - Number(project.amount_paid), 0)), false],
    ]
    : [
      ["Total nilai proyek", formatIDR(project.total_amount), false],
      [`Persentase DP (${Number(project.dp_percentage)}%)`, formatIDR(project.dp_amount), false],
      ["Sudah dibayar", formatIDR(project.amount_paid), false],
      ["Tagihan invoice ini", formatIDR(invoice.amount), true],
      [invoice.invoice_type === "dp" ? "Sisa setelah DP dibayar" : "Sisa tagihan proyek", formatIDR(invoice.invoice_type === "dp" ? Math.max(Number(project.total_amount) - Number(project.dp_amount), 0) : Math.max(Number(project.total_amount) - Number(project.amount_paid), 0)), false],
    ];
  drawRect(summaryX, summaryTop, summaryWidth, 19, LIGHT);
  drawText("RINGKASAN PEMBAYARAN", summaryX + 9, summaryTop + 5, 7, bold, BRAND);
  summaryRows.forEach(([label, value, emphasis], index) => {
    const rowTop = summaryTop + 29 + index * 18;
    drawText(label, summaryX + 9, rowTop, 8, emphasis ? bold : regular, emphasis ? BRAND : MUTED);
    drawRight(value, PAGE_WIDTH - MARGIN - 9, rowTop, 8, emphasis ? bold : regular, emphasis ? BRAND : DARK);
  });
  const statusTop = summaryTop + 29 + summaryRows.length * 18 + 3;
  drawRect(summaryX, statusTop, summaryWidth, 27, rgb(0.94, 0.97, 0.94), LINE);
  drawText("STATUS INVOICE", summaryX + 9, statusTop + 5, 6.5, bold, MUTED);
  drawRight(invoiceStatusLabel(invoice.status), PAGE_WIDTH - MARGIN - 9, statusTop + 6, 8, bold, BRAND);

  drawLine(812);
  drawText("Dokumen elektronik diterbitkan oleh Kiki Kreator - Jasa Desain.", MARGIN, 820, 7, regular, MUTED);
  drawRight(project.project_code, PAGE_WIDTH - MARGIN, 820, 7, bold, BRAND);

  return pdf.save();
}
