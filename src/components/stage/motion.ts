import { Matrix4, Quaternion, Vector3 } from "three";
import { startJoints } from "@/lib/paint/approach";
import { solveIK } from "@/lib/paint/ik";
import { waypointQuaternion } from "@/lib/paint/plan";
import type { Waypoint } from "@/lib/trajectory/patterns";
import { arrivalTimes } from "@/lib/trajectory/timing";

const EVERY = 0.12; // s between the stored poses
const ONE = new Vector3(1, 1, 1);

/** How the arm goes through a path without a paint job, at the speed of the robot program. Null when it cannot be followed. */
export function createMotion(points: Waypoint[]) {
  if (points.length < 2) return null;
  const times = arrivalTimes(points), duration = times[times.length - 1];
  const P = points.map((p) => new Vector3(p.x, p.y, p.z)), Q = points.map((p) => waypointQuaternion(p));
  const pos = new Vector3(), quat = new Quaternion(), pose = new Matrix4();
  const solve = (t: number, near: number[]) => {
    let i = times.findIndex((x) => x >= t);
    if (i < 0) i = times.length - 1;
    if (!i) return solveIK(pose.compose(P[0], Q[0], ONE), near);
    const k = times[i] > times[i - 1] ? (t - times[i - 1]) / (times[i] - times[i - 1]) : 1;
    return solveIK(pose.compose(pos.lerpVectors(P[i - 1], P[i], k), quat.slerpQuaternions(Q[i - 1], Q[i], k), ONE), near);
  };
  // Solved once from start to end: only then is it known how the arm is folded in the middle
  const first = startJoints(points);
  if (!first || duration <= 0) return null;
  const table = [first];
  const steps = Math.min(4000, Math.ceil(duration / EVERY));
  for (let k = 1; k <= steps; k++) {
    const q = solve((k / steps) * duration, table[k - 1]);
    if (!q) return null;
    table.push(q);
  }
  return {
    duration,
    start: first,
    at: (t: number) => solve(Math.max(0, Math.min(duration, t)), table[Math.round((Math.max(0, Math.min(duration, t)) / duration) * steps)]) ?? table[0],
    /** Some poses along the way, to find out how much room the arm takes. */
    poses: Array.from({ length: 9 }, (_, i) => table[Math.round((i / 8) * steps)]),
  };
}
export type Motion = NonNullable<ReturnType<typeof createMotion>>;

export type SimState = "idle" | "approach" | "playing" | "paused" | "done";

/** Plays a path without a paint job. Paint jobs have the same in robot/paintScene, together with the glue. */
export function createPlayer() {
  let points: Waypoint[] = [];
  let times: number[] = [];
  let motion: Motion | null | undefined; // undefined = not worked out yet
  let state: SimState = "idle";
  let time = 0, speed = 1, jump = false;
  const ready = () => (motion === undefined ? (motion = createMotion(points)) : motion);
  return {
    get state() {
      return state;
    },
    get time() {
      return time;
    },
    get duration() {
      return times.at(-1) ?? 0;
    },
    /** Null when the arm cannot follow the path. */
    get motion() {
      return ready();
    },
    set(next: Waypoint[]) {
      points = next;
      times = arrivalTimes(next);
      motion = undefined;
      state = "idle";
      time = 0;
    },
    play() {
      if (!ready()) return;
      if (state === "paused") state = "playing";
      else if (state === "idle" || state === "done") {
        time = 0;
        state = "approach";
      }
    },
    pause() {
      if (state === "playing" || state === "approach") state = "paused";
    },
    reset() {
      state = "idle";
      time = 0;
    },
    seek(t: number) {
      const m = ready();
      if (!m) return;
      time = Math.max(0, Math.min(m.duration, t));
      state = time >= m.duration ? "done" : "paused";
      jump = true;
    },
    setSpeed: (s: number) => void (speed = s),
    /** The point the arm is moving to, from 1. */
    get point() {
      const i = times.findIndex((t) => t > time);
      return state === "idle" || state === "approach" ? 0 : i < 0 ? points.length + 1 : i + 1;
    },
    /** Joints for this frame, and whether the arm is exactly there or on its way; null when it may stay as it is. */
    update(dt: number, joints: number[]): { q: number[]; rigid: boolean } | null {
      if (state === "idle") return null;
      const m = ready();
      if (!m) return null;
      if (state === "approach") {
        if (m.start.every((v, i) => Math.abs(v - joints[i]) < 0.006)) state = "playing";
        return { q: m.start, rigid: false };
      }
      if (state === "playing") {
        time = Math.min(m.duration, time + dt * speed);
        if (time >= m.duration) state = "done";
        return { q: m.at(time), rigid: true };
      }
      if (!jump) return { q: joints, rigid: true };
      jump = false;
      return { q: m.at(time), rigid: true };
    },
  };
}
