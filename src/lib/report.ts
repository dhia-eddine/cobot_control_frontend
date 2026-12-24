import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { format, isSameDay } from "date-fns";
import type { Kpi } from "@/app/(pages)/cobots/[reference]/types";
import type { GlueOverview } from "@/hooks/useGlue";
import { ACTIVITY, ACTIVITY_SOFT, formatDuration, isCompleted, isPaintJob, jobSeconds, NO_COLOR, NO_COLOR_GREY, spraySeconds, summarizeSpan, type Bucket } from "./kpi";
import { glueName, isPale, withUsedColors } from "./paint/colors";
import { formatVolume } from "./paint/deposit";

export interface ReportInput {
  cobot: string;
  jobs: Kpi[];
  /** Glues and their levels now; null when they could not be loaded. */
  glue: Pick<GlueOverview, "tanks" | "names"> | null;
  start: Date;
  /** Last moment included. */
  end: Date;
  /** Adds a page listing every job. */
  withJobs: boolean;
  /** Data URL of the logo (453 x 129 px). */
  logo?: string;
  now?: Date;
}

const PAGE = { w: 210, h: 297, margin: 14 };
const WIDTH = PAGE.w - 2 * PAGE.margin;
const INK = "#18181b", MUTED = "#71717a", LINE = "#e4e4e7", PANEL = "#fafafa", BRAND = "#0d9488";
const day = (d: Date) => format(d, "d MMM yyyy");

interface Series {
  name: string;
  color: string;
  value: (b: Bucket) => number;
}

/** Production report as a PDF: summary and charts on the first page, then the list of jobs. */
export function buildReport({ cobot, jobs: all, glue, start, end, withJobs, logo, now = new Date() }: ReportInput): jsPDF {
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const { jobs, buckets, now: t } = summarizeSpan(all, start, end);
  const period = isSameDay(start, end) ? day(start) : `${day(start)} – ${day(end)}`;
  pdf.setProperties({ title: `Production report - ${cobot}`, subject: period });

  const text = (s: string, x: number, y: number, size: number, color = INK, o: { bold?: boolean; align?: "left" | "right" | "center" } = {}) => {
    pdf.setFont("helvetica", o.bold ? "bold" : "normal").setFontSize(size).setTextColor(color);
    pdf.text(s, x, y, { align: o.align ?? "left" });
  };
  const panel = (x: number, y: number, w: number, h: number, fill = "#ffffff") =>
    pdf.setDrawColor(LINE).setLineWidth(0.25).setFillColor(fill).roundedRect(x, y, w, h, 2.5, 2.5, "FD");
  const swatch = (x: number, y: number, color: string) => {
    pdf.setFillColor(color).setDrawColor("#a1a1aa").setLineWidth(0.15);
    pdf.circle(x, y, 1.3, isPale(color) ? "FD" : "F");
  };

  // --- Header ---
  pdf.setFillColor(BRAND).rect(0, 0, PAGE.w, 2.5, "F");
  if (logo) pdf.addImage(logo, "PNG", PAGE.w - PAGE.margin - 35, 11, 35, 10);
  text("Production report", PAGE.margin, 18, 20, INK, { bold: true });
  text(`${cobot}  ·  ${period}`, PAGE.margin, 25, 10.5, MUTED);

  // --- Headline numbers ---
  const perPart = t.parts ? `${formatVolume(t.partsGlue / t.parts)} per part` : "No parts painted";
  const cards = [
    ["Parts painted", String(t.parts), `${t.completed} of ${t.jobs} jobs finished`],
    ["Glue used", formatVolume(t.glue), perPart],
    ["Robot time", formatDuration(t.robotS), `${formatDuration(t.sprayS)} spraying`],
    ["Average time per part", t.parts ? formatDuration(t.partsS / t.parts) : "-", t.sprayS ? `${formatVolume(t.glue / (t.sprayS / 60))}/min while spraying` : "Start to finish"],
  ];
  const gap = 4;
  const cardW = (WIDTH - gap * 3) / 4;
  cards.forEach(([label, value, note], i) => {
    const x = PAGE.margin + i * (cardW + gap);
    panel(x, 32, cardW, 25, PANEL);
    text(label, x + 4, 38.5, 8.5, MUTED);
    text(value, x + 4, 46.5, 15, INK, { bold: true });
    text(note, x + 4, 52.5, 7.5, MUTED);
  });

  // --- Charts ---
  const chart = (title: string, unit: string, series: Series[], x: number, y: number, w: number, h: number, empty: string, whole = false) => {
    panel(x, y, w, h);
    text(title, x + 5, y + 7.5, 10.5, INK, { bold: true });
    text(unit, x + 5, y + 12, 8, MUTED);
    const totals = buckets.map((b) => series.reduce((s, c) => s + c.value(b), 0));
    const max = Math.max(0, ...totals);
    if (max <= 0) return text(empty, x + w / 2, y + h / 2 + 4, 9, MUTED, { align: "center" });
    let top = y + 17;
    if (series.length > 1) {
      let lx = x + 5;
      for (const s of series) {
        swatch(lx + 1.3, y + 16.6, s.color);
        text(s.name, lx + 4, y + 17.6, 8, MUTED);
        lx += pdf.getTextWidth(s.name) + 9;
      }
      top += 6;
    }
    const step = whole ? Math.max(1, Math.ceil(niceStep(max / 4))) : niceStep(max / 4);
    const lines = Math.ceil(max / step - 1e-9);
    const left = x + 15, right = x + w - 5, bottom = y + h - 9;
    const toY = (v: number) => bottom - (v / (lines * step)) * (bottom - top);
    for (let i = 0; i <= lines; i++) {
      pdf.setDrawColor(LINE).setLineWidth(0.2).line(left, toY(i * step), right, toY(i * step));
      text(Number((i * step).toFixed(2)).toLocaleString("en-GB"), left - 2, toY(i * step) + 1, 7.5, MUTED, { align: "right" });
    }
    const slot = (right - left) / buckets.length;
    const barW = Math.min(7, slot * 0.65);
    const every = Math.ceil(buckets.length / Math.floor((right - left) / 15));
    buckets.forEach((b, i) => {
      const cx = left + slot * (i + 0.5);
      let base = 0;
      const parts = series.filter((s) => s.value(b) > 0);
      parts.forEach((s, k) => {
        const y0 = toY(base), y1 = toY(base + s.value(b));
        const isTop = k === parts.length - 1;
        const height = Math.max(0.3, y0 - y1 - (isTop ? 0 : 0.4));
        pdf.setFillColor(s.color).setDrawColor("#94a3b8").setLineWidth(0.15);
        const style = isPale(s.color) ? "FD" : "F";
        if (isTop && height > 2) {
          // Rounded at the top, square at the bottom
          const r = Math.min(0.9, barW / 2), q = r * 0.45;
          pdf.lines([[0, r - height], [0, q - r, r - q, -r, r, -r], [barW - 2 * r, 0], [r - q, 0, r, r - q, r, r], [0, height - r]], cx - barW / 2, y0, [1, 1], style, true);
        } else pdf.rect(cx - barW / 2, y0 - height, barW, height, style);
        base += s.value(b);
      });
      if (i % every === 0) text(b.label, cx, bottom + 4.5, 7.5, MUTED, { align: "center" });
    });
  };

  const inLitres = Math.max(...buckets.map((b) => b.glue)) >= 2000;
  const glues = withUsedColors(glue?.names ?? [], jobs);
  const glueSeries = [...glues, { color: NO_COLOR, name: "Colour not recorded" }]
    .map((c) => ({ name: c.name, color: c.color === NO_COLOR ? NO_COLOR_GREY : c.color, value: (b: Bucket) => (b.colors[c.color] ?? 0) / (inLitres ? 1000 : 1) }))
    .filter((s) => buckets.some((b) => s.value(b) > 0));
  const inHours = Math.max(...buckets.map((b) => b.spraying + b.moving)) >= 180;
  const k = inHours ? 60 : 1;
  chart("Glue used by colour", inLitres ? "Litres sprayed" : "Millilitres sprayed", glueSeries, PAGE.margin, 62, WIDTH, 66, "No glue was sprayed in this period");
  const half = (WIDTH - gap) / 2;
  chart("Robot time", inHours ? "Hours of operation" : "Minutes of operation", [
    { name: "Spraying", color: ACTIVITY, value: (b) => b.spraying / k },
    { name: "Moving without spraying", color: ACTIVITY_SOFT, value: (b) => b.moving / k },
  ], PAGE.margin, 132, half, 58, "No jobs in this period");
  chart("Jobs that finished", "Painted parts, and movements without glue", [{ name: "Parts", color: ACTIVITY, value: (b) => b.parts }, { name: "Movements", color: ACTIVITY_SOFT, value: (b) => b.movements }], PAGE.margin + half + gap, 132, half, 58, "No jobs in this period", true);

  // --- Glue by colour ---
  const table = {
    theme: "plain" as const,
    margin: { left: PAGE.margin, right: PAGE.margin, top: 18, bottom: 18 },
    styles: { font: "helvetica", fontSize: 8.5, textColor: INK, cellPadding: { top: 1.5, bottom: 1.5, left: 3, right: 3 }, lineColor: LINE, lineWidth: { bottom: 0.2 } },
    headStyles: { fontStyle: "bold" as const, textColor: MUTED, fillColor: PANEL, fontSize: 8 },
  };
  const usedBy = (color: string) => jobs.filter((j) => (j.quantityGlueUsed ?? 0) > 0 && (j.glueColor?.toLowerCase() ?? NO_COLOR) === color);
  const rows = [...glues, { color: NO_COLOR, name: "Colour not recorded" }].flatMap(({ color, name }) => {
    const list = usedBy(color);
    const tank = glue?.tanks.find((x) => x.color === color);
    if (!tank && !list.length) return []; // deleted glues only appear when they were used
    const litres = list.reduce((s, j) => s + j.quantityGlueUsed!, 0);
    const level = !tank ? (glue && color !== NO_COLOR ? "Deleted" : "-") : tank.configured ? `${formatVolume(tank.remaining)} of ${formatVolume(tank.capacity)}` : "Not filled yet";
    return [{ color, cells: [name, String(list.length), formatVolume(litres), t.glue ? `${Math.round((litres / t.glue) * 100)}%` : "-", level] }];
  });
  text("Glue by colour", PAGE.margin, 199, 11, INK, { bold: true });
  autoTable(pdf, {
    ...table,
    startY: 202,
    head: [["Colour", "Jobs", "Glue used", "Share", `Left in the tank (${format(now, "d MMM, HH:mm")})`]],
    body: rows.map((r) => r.cells),
    columnStyles: { 0: { cellWidth: 52 }, 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right", cellWidth: 58 } },
    didParseCell: (d) => {
      if (d.section === "head" && d.column.index > 0) d.cell.styles.halign = "right";
      if (d.section === "body" && d.column.index === 0) d.cell.styles.cellPadding = { top: 1.5, bottom: 1.5, left: 8, right: 3 };
    },
    didDrawCell: (d) => {
      if (d.section === "body" && d.column.index === 0) swatch(d.cell.x + 4.3, d.cell.y + d.cell.height / 2, rows[d.row.index].color === NO_COLOR ? NO_COLOR_GREY : rows[d.row.index].color);
    },
  });

  // --- Jobs ---
  if (withJobs && jobs.length) {
    pdf.addPage();
    text("Jobs", PAGE.margin, 20, 14, INK, { bold: true });
    text(`${jobs.length} ${jobs.length === 1 ? "job" : "jobs"}, oldest first`, PAGE.margin, 25.5, 9, MUTED);
    autoTable(pdf, {
      ...table,
      startY: 30,
      showFoot: "lastPage",
      head: [["Job", "Started", "Glue", "Amount", "Spraying", "Robot time", "Result"]],
      body: jobs.map((j) => [
        `#${j.id}`,
        format(new Date(j.startDate), "d MMM yyyy, HH:mm"),
        isPaintJob(j) ? glueName(j.glueColor, glues) : "Movement only",
        isPaintJob(j) ? formatVolume(j.quantityGlueUsed!) : "-",
        isPaintJob(j) ? formatDuration(spraySeconds(j)) : "-",
        formatDuration(jobSeconds(j)),
        isCompleted(j) ? "Completed" : j.outcome === "failed" ? "Failed" : "Stopped",
      ]),
      foot: [["Total", "", "", formatVolume(t.glue), formatDuration(t.sprayS), formatDuration(t.robotS), `${t.completed} completed`]],
      footStyles: { fontStyle: "bold", textColor: INK, fillColor: PANEL },
      columnStyles: { 0: { cellWidth: 14, textColor: MUTED }, 1: { cellWidth: 36 }, 2: { cellWidth: 40 }, 3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right" }, 6: { cellWidth: 26 } },
      didParseCell: (d) => {
        if (d.section !== "body" && d.column.index > 2 && d.column.index < 6) d.cell.styles.halign = "right";
        if (d.section === "body" && d.column.index === 2) {
          if (isPaintJob(jobs[d.row.index])) d.cell.styles.cellPadding = { top: 1.5, bottom: 1.5, left: 8, right: 3 };
          else d.cell.styles.textColor = MUTED;
        }
      },
      didDrawCell: (d) => {
        if (d.section !== "body" || d.column.index !== 2 || !isPaintJob(jobs[d.row.index])) return;
        swatch(d.cell.x + 4.3, d.cell.y + d.cell.height / 2, jobs[d.row.index].glueColor ?? NO_COLOR_GREY);
      },
    });
  }

  // --- Footer on every page ---
  const pages = pdf.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i);
    pdf.setDrawColor(LINE).setLineWidth(0.2).line(PAGE.margin, PAGE.h - 13, PAGE.w - PAGE.margin, PAGE.h - 13);
    text(`Cobot Control  ·  ${cobot}  ·  Created ${format(now, "d MMM yyyy, HH:mm")}`, PAGE.margin, PAGE.h - 8.5, 8, MUTED);
    text(`Page ${i} of ${pages}`, PAGE.w - PAGE.margin, PAGE.h - 8.5, 8, MUTED, { align: "right" });
  }
  return pdf;
}

/** 1, 2, 2.5 or 5 times a power of ten. */
function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].find((m) => m * p >= raw - 1e-9)! * p;
}
