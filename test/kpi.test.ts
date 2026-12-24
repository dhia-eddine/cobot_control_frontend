import { test } from "node:test";
import assert from "node:assert/strict";
import type { Kpi } from "@/app/(pages)/cobots/[reference]/types";
import { formatDuration, neededSince, summarize, summarizeSpan, totals } from "@/lib/kpi";

const at = (day: number, hour: number, minutes = 0) => new Date(2026, 2, day, hour, minutes).toISOString();
let id = 0;
const job = (day: number, hour: number, minutes: number, more: Partial<Kpi> = {}) =>
  ({ id: ++id, startDate: at(day, hour), endDate: at(day, hour, minutes), sprayingTime: null, quantityGlueUsed: null, glueColor: null, ...more }) as Kpi;

test("a part is a paint job that ran to its end; all glue and time counts", () => {
  const t = totals([
    job(10, 8, 2, { outcome: "completed", quantityGlueUsed: 0.1, sprayingTime: 60 }),
    job(10, 9, 4), // a movement, from before outcomes were recorded
    job(10, 10, 1, { outcome: "stopped", quantityGlueUsed: 0.05, sprayingTime: 30 }),
    job(10, 11, 1, { outcome: "failed" }),
  ]);
  assert.deepEqual([t.jobs, t.completed, t.parts, t.paintJobs, t.partsS, t.robotS, t.sprayS], [4, 2, 1, 2, 120, 480, 90]);
  assert.ok(Math.abs(t.glue - 0.15) < 1e-9 && Math.abs(t.partsGlue - 0.1) < 1e-9);
});

test("a pause is not work", () => {
  assert.equal(totals([job(10, 8, 2, { pausedTime: 90, quantityGlueUsed: 0.1 })]).partsS, 30);
});

test("asks the server for enough to compare with the time before", () => {
  const now = new Date(2026, 2, 10, 12);
  for (const range of ["day", "week", "month", "year"] as const) {
    const since = neededSince(range, now)!;
    const early = { ...job(1, 0, 1), startDate: since, endDate: since } as Kpi; // the oldest one that is asked for
    const before = { ...early, startDate: new Date(since.getTime() - 1000) } as Kpi;
    assert.equal(summarize([early], range, now).before!.jobs, 1, range);
    assert.equal(summarize([before], range, now).before!.jobs, 0, range);
  }
  assert.equal(neededSince("all", now), null);
});

test("plain moves have no spraying time", () => {
  assert.equal(totals([job(10, 8, 2, { sprayingTime: 120 })]).sprayS, 0);
});

test("a span keeps its empty days and leaves out other days", () => {
  const { buckets, jobs } = summarizeSpan([job(9, 8, 2), job(10, 8, 2), job(12, 8, 2, { quantityGlueUsed: 0.2, glueColor: "#FF0000" }), job(14, 8, 2)], new Date(2026, 2, 10), new Date(2026, 2, 12, 23, 59));
  assert.equal(jobs.length, 2);
  assert.deepEqual(buckets.map((b) => b.jobs), [1, 0, 1]);
  assert.deepEqual(buckets[2].colors, { "#ff0000": 200 });
});

test("a day is compared with the same hours of the day before", () => {
  const s = summarize([job(10, 9, 1), job(9, 9, 1), job(9, 20, 1)], "day", new Date(2026, 2, 10, 12));
  assert.equal(s.now.jobs, 1);
  assert.equal(s.before && s.before.jobs, 1);
});

test("no jobs at all", () => {
  for (const range of ["day", "week", "month", "year", "all"] as const) assert.equal(summarize([], range).now.jobs, 0);
});

test("durations", () => {
  assert.deepEqual([8, 141, 3900, 59.6].map(formatDuration), ["8 s", "2 min 21 s", "1 h 05 min", "1 min 00 s"]);
});
