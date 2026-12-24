import { test } from "node:test";
import assert from "node:assert/strict";
import type { Kpi } from "@/app/(pages)/cobots/[reference]/types";
import { daysBetween, jobTape } from "@/lib/tape";

const job = (id: number, start: Date, end: Date) => ({ id, startDate: start, endDate: end }) as unknown as Kpi;
const d = (day: number, h = 0, m = 0) => new Date(2026, 2, day, h, m);

test("one row per day, newest first, only the hours that were worked", () => {
  const { days, hours } = jobTape([job(1, d(10, 8, 30), d(10, 9)), job(2, d(12, 14), d(12, 15, 30))], d(10), d(12, 23, 59));
  assert.deepEqual(days.map((x) => x.key), ["2026-03-12", "2026-03-11", "2026-03-10"]);
  assert.deepEqual(days.map((x) => x.jobs.length), [1, 0, 1]);
  assert.equal(hours[0], 8);
  assert.equal(hours.at(-1), 16);
  const [first] = days[2].jobs;
  assert.ok(Math.abs(first.left - 6.25) < 1e-9 && Math.abs(first.width - 6.25) < 1e-9); // 8:30 to 9:00 of 8 to 16
});

test("a job over midnight shows on both days", () => {
  const { days, hours } = jobTape([job(1, d(10, 23), d(11, 1))], d(10), d(11, 23));
  assert.deepEqual(days.map((x) => x.jobs.length), [1, 1]);
  assert.deepEqual([hours[0], hours.at(-1)], [0, 24]);
});

test("the marks on the axis are evenly spaced and stay inside the day", () => {
  for (const [a, b] of [[10, 19], [0, 24], [15, 24], [22, 24], [3, 17], [5, 6]]) {
    const { hours } = jobTape([job(1, d(10, a), d(10, b))], d(10), d(10, 23));
    const steps = hours.slice(1).map((h, i) => h - hours[i]);
    assert.equal(new Set(steps).size, 1, `${a} to ${b}: ${hours}`);
    assert.ok(hours[0] >= 0 && hours[0] <= a && hours.at(-1)! >= b && hours.at(-1)! <= 24, `${a} to ${b}: ${hours}`);
  }
});

test("no jobs still gives an axis", () => {
  const { days, hours } = jobTape([], d(10), d(12));
  assert.equal(days.length, 3);
  assert.ok(hours.length >= 2 && hours[0] < hours.at(-1)!);
});

test("counts whole days, also where the clocks change", () => {
  assert.equal(daysBetween(d(10, 22), d(12, 1)), 3);
  assert.equal(daysBetween(d(10), d(10, 23)), 1);
  assert.equal(daysBetween(d(20), new Date(2026, 3, 5)), 17);
});
