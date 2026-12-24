import { addDays, format, isSameDay, startOfDay } from "date-fns";
import type { Kpi } from "@/app/(pages)/cobots/[reference]/types";

export interface TapeDay {
  key: string;
  /** "Tue 23 Dec" */
  label: string;
  today: boolean;
  jobs: { job: Kpi; /** Per cent of the shown hours. */ left: number; width: number }[];
}
export interface Tape {
  days: TapeDay[];
  /** Hours marked on the axis, first and last included. */
  hours: number[];
}

const HOUR = 3_600_000;
const hourOfDay = (d: Date) => d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;

/**
 * When the robot worked: one row per day, newest first, only the hours in which anything happened. A job that runs past
 * midnight is drawn on both days.
 */
export function jobTape(jobs: Kpi[], from: Date, to: Date): Tape {
  const spans = jobs.map((job) => ({ job, start: new Date(job.startDate), end: new Date(job.endDate) })).filter((s) => s.end >= s.start);
  const parts: { job: Kpi; day: Date; from: number; to: number }[] = [];
  for (const s of spans) {
    for (let day = startOfDay(s.start); day <= s.end; day = addDays(day, 1)) {
      const next = addDays(day, 1);
      parts.push({ job: s.job, day, from: s.start > day ? hourOfDay(s.start) : 0, to: s.end < next ? hourOfDay(s.end) : 24 });
    }
  }
  const start = parts.length ? Math.floor(Math.min(...parts.map((p) => p.from))) : 8;
  const end = parts.length ? Math.max(start + 1, Math.ceil(Math.max(...parts.map((p) => p.to)))) : 18;
  const step = end - start <= 6 ? 1 : end - start <= 12 ? 2 : 4;
  const size = Math.ceil((end - start) / step) * step; // whole steps, so that the marks are evenly spaced
  const first = Math.min(start, 24 - size);
  const hours = Array.from({ length: size / step + 1 }, (_, i) => first + i * step);

  const days: TapeDay[] = [];
  for (let day = startOfDay(to); day >= startOfDay(from); day = addDays(day, -1)) {
    days.push({
      key: format(day, "yyyy-MM-dd"),
      label: format(day, "EEE d MMM"),
      today: isSameDay(day, new Date()),
      jobs: parts
        .filter((p) => isSameDay(p.day, day))
        .map((p) => ({ job: p.job, left: ((p.from - first) / size) * 100, width: ((p.to - p.from) / size) * 100 })),
    });
  }
  return { days, hours };
}

/** Whole days between two moments, both included. */
export const daysBetween = (from: Date, to: Date) => Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / (24 * HOUR)) + 1;
