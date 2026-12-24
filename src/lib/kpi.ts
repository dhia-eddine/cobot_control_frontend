import { addDays, addHours, addMonths, differenceInCalendarDays, format, startOfDay, startOfHour, startOfMonth } from "date-fns";
import type { Kpi } from "@/app/(pages)/cobots/[reference]/types";

export type Range = "day" | "week" | "month" | "year" | "all";
export const RANGES: { value: Range; label: string; previous: string | null }[] = [
  { value: "day", label: "Today", previous: "yesterday" },
  { value: "week", label: "7 days", previous: "the previous 7 days" },
  { value: "month", label: "30 days", previous: "the previous 30 days" },
  { value: "year", label: "12 months", previous: "the previous 12 months" },
  { value: "all", label: "All", previous: null },
];

/** Glue of jobs without a recorded colour. */
export const NO_COLOR = "none";
export const NO_COLOR_GREY = "#a1a1aa";

/** Slate is for robot activity: every other hue on these pages is a glue colour. */
export const ACTIVITY = "#334155";
export const ACTIVITY_SOFT = "#b4c0d0";

/** At work: without the pauses. */
export const jobSeconds = (k: Kpi) => Math.max(0, (new Date(k.endDate).getTime() - new Date(k.startDate).getTime()) / 1000 - (k.pausedTime ?? 0));
export const isPaintJob = (k: Kpi) => k.quantityGlueUsed != null;
/** Seconds with the gun on. For plain moves the bridge stores the whole duration there, so those do not count. */
export const spraySeconds = (k: Kpi) => (isPaintJob(k) ? k.sprayingTime ?? 0 : 0);

/** Jobs from before outcomes were recorded count as completed. */
export const outcomeOf = (k: Kpi) => k.outcome ?? "completed";
export const isCompleted = (k: Kpi) => outcomeOf(k) === "completed";
export const OUTCOMES = {
  completed: { text: "Completed", signal: "ready", look: "text-success" },
  stopped: { text: "Stopped", signal: "pause", look: "text-warning-strong" },
  failed: { text: "Failed", signal: "stop", look: "text-destructive" },
} as const;

/** A part is a job that put glue on something and ran to its end. Other completed jobs are only movements. */
export const isPart = (k: Kpi) => isCompleted(k) && (k.quantityGlueUsed ?? 0) > 0;

export interface Totals {
  /** All jobs, those that ran to their end, and those of them that painted a part. */
  jobs: number;
  completed: number;
  parts: number;
  /** Seconds and litres of the painted parts. */
  partsS: number;
  partsGlue: number;
  paintJobs: number;
  /** Litres. */
  glue: number;
  robotS: number;
  sprayS: number;
}

export function totals(jobs: Kpi[]): Totals {
  const t: Totals = { jobs: jobs.length, completed: 0, parts: 0, partsS: 0, partsGlue: 0, paintJobs: 0, glue: 0, robotS: 0, sprayS: 0 };
  for (const k of jobs) {
    if (isPaintJob(k)) t.paintJobs++;
    if (isCompleted(k)) t.completed++;
    if (isPart(k)) {
      t.parts++;
      t.partsS += jobSeconds(k);
      t.partsGlue += k.quantityGlueUsed ?? 0;
    }
    t.glue += k.quantityGlueUsed ?? 0;
    t.robotS += jobSeconds(k);
    t.sprayS += spraySeconds(k);
  }
  return t;
}

export interface Bucket {
  /** Axis label, and the longer one for tooltips. */
  label: string;
  title: string;
  jobs: number;
  /** Painted parts, and completed jobs that only moved. */
  parts: number;
  movements: number;
  /** Minutes. */
  spraying: number;
  moving: number;
  /** Millilitres. */
  glue: number;
  gluePerPart: number | null;
  /** Millilitres by hex colour, or NO_COLOR. */
  colors: Record<string, number>;
}

/** Jobs from `start` to `end`, split into hours, days or months. Empty ones are kept, so gaps show. */
export function summarizeSpan(all: Kpi[], start: Date, end: Date, unit?: "hour" | "day" | "month") {
  const time = (k: Kpi) => new Date(k.startDate).getTime();
  const days = differenceInCalendarDays(end, start);
  unit ??= days < 1 ? "hour" : days > 45 ? "month" : "day";
  const floor = { hour: startOfHour, day: startOfDay, month: startOfMonth }[unit];
  const next = { hour: addHours, day: addDays, month: addMonths }[unit];
  const [short, long] = { hour: ["HH:mm", "d MMM, HH:mm"], day: ["d MMM", "EEEE d MMMM"], month: ["MMM yy", "MMMM yyyy"] }[unit];
  const jobs = all.filter((k) => time(k) >= start.getTime() && time(k) <= end.getTime());

  const groups = new Map<number, Kpi[]>();
  for (let t = floor(start); t <= end; t = next(t, 1)) groups.set(t.getTime(), []);
  for (const k of jobs) {
    const key = floor(new Date(k.startDate)).getTime();
    const g = groups.get(key);
    if (g) g.push(k);
    else groups.set(key, [k]);
  }
  const buckets = [...groups].sort((a, b) => a[0] - b[0]).map(([t, g]): Bucket => {
    const s = totals(g);
    const colors: Record<string, number> = {};
    for (const k of g) {
      if (!k.quantityGlueUsed) continue;
      const c = k.glueColor?.toLowerCase() ?? NO_COLOR;
      colors[c] = (colors[c] ?? 0) + k.quantityGlueUsed * 1000;
    }
    return {
      label: format(t, short),
      title: format(t, long),
      jobs: s.jobs,
      parts: s.parts,
      movements: s.completed - s.parts,
      spraying: s.sprayS / 60,
      moving: Math.max(0, s.robotS - s.sprayS) / 60,
      glue: s.glue * 1000,
      gluePerPart: s.parts ? (s.partsGlue * 1000) / s.parts : null,
      colors,
    };
  });
  return { jobs, buckets, start, end, now: totals(jobs) };
}

/** Jobs older than this are not needed to show `range` and to compare it with the time before; null = all are. */
export function neededSince(range: Range, now = new Date()): Date | null {
  if (range === "all") return null;
  if (range === "year") return addMonths(startOfMonth(now), -23);
  return addDays(startOfDay(now), { day: -1, week: -13, month: -59 }[range]);
}

export function summarize(all: Kpi[], range: Range, now = new Date()) {
  const time = (k: Kpi) => new Date(k.startDate).getTime();
  let start: Date;
  let unit: "hour" | "day" | "month" = "day";
  let previous: [Date, Date] | null = null;
  if (range === "day") {
    [start, unit] = [startOfDay(now), "hour"];
    previous = [addDays(start, -1), addDays(now, -1)];
  } else if (range === "week" || range === "month") {
    const days = range === "week" ? 7 : 30;
    start = startOfDay(addDays(now, 1 - days));
    previous = [addDays(start, -days), addDays(now, -days)];
  } else if (range === "year") {
    [start, unit] = [startOfMonth(addMonths(now, -11)), "month"];
    previous = [addMonths(start, -12), addMonths(now, -12)];
  } else {
    const first = all.length ? new Date(Math.min(...all.map(time))) : now;
    unit = differenceInCalendarDays(now, first) > 45 ? "month" : "day";
    start = unit === "month" ? startOfMonth(first) : startOfDay(new Date(Math.min(first.getTime(), addDays(now, -6).getTime())));
  }

  const before = previous && all.filter((k) => time(k) >= previous[0].getTime() && time(k) < previous[1].getTime());
  return { ...summarizeSpan(all, start, now, unit), before: before && totals(before) };
}

/** "1 h 05 min", "2 min 21 s" or "8 s". */
export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  if (s >= 3600) return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")} min`;
  if (s >= 60) return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
  return `${s} s`;
}
