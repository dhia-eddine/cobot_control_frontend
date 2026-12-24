import type { Waypoint } from "./patterns";
import { MOVE_SPEED, TURN_SPEED } from "./safety";
import { rotationOf } from "../paint/reach";

/** Seconds from the first point to every point, at the speed of the robot program. */
export function arrivalTimes(points: Waypoint[]): number[] {
  const turns = points.map(rotationOf);
  const times = [0];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    times.push(times[i - 1] + Math.max(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / MOVE_SPEED, turns[i].angleTo(turns[i - 1]) / TURN_SPEED));
  }
  return times;
}

/** Seconds from the first point to the last. */
export const pathSeconds = (points: Waypoint[]) => arrivalTimes(points).at(-1) ?? 0;

/** Seconds that are left when the arm sets off to point `point` (from 1; 0 = still on its way to the first). */
export function secondsLeft(times: number[], point: number): number {
  return times.length ? times[times.length - 1] - times[Math.max(0, Math.min(point - 2, times.length - 1))] : 0;
}
