import { Vector3 } from "three";
import { armReaches, BASE_KEEP_OUT, rotationOf } from "../paint/reach";
import type { Waypoint } from "./patterns";

/**
 * Conservative workspace for the UR10e. Values in metres, UR base frame. The reach itself is not a fixed distance:
 * see armReaches().
 * These are UI guard rails, not a replacement for the robot's own safety configuration.
 */
export const SAFE_LIMITS = {
  minRadius: BASE_KEEP_OUT, // keep away from the base column / singularity near the base axis
  minZ: 0.05, // stay above the table surface
  maxZ: 0.9,
  maxStep: 0.15, // longest straight move between two waypoints
  warnApproach: 0.5, // first move from the robot's current position
  // Going around the robot: the base joint (and the last wrist joint, which counter-rotates to keep
  // the tool orientation) turn with the path. UR joints stop at +/-360 deg (protective stop C150A0).
  jointLimitDeg: 350, // a little margin before the controller's own limit
  warnSweepDeg: 180, // path swings more than half-way around the robot
  maxSweepDeg: 300, // almost a full turn: fails from most starting configurations
  windUpWarnDeg: 270, // robot already wound up before starting
  tool: 0, // length of the tool on the flange (m); its tip must stay above the table
};

export const MOVE_SPEED = 0.08; // m/s - MoveL speed in rtde_control_loop.urp

/** rad/s - how fast the tool turns at most during such a move. */
export const TURN_SPEED = 0.8;

export type Severity = "error" | "warning";
export interface Issue {
  severity: Severity;
  message: string;
  indexes: number[]; // waypoints concerned (0-based)
}

/** One finding on one waypoint, before grouping. */
interface Finding {
  severity: Severity;
  rule: string; // groups identical problems: "Points 1–17: ..."
  text: string; // describes the problem, without the point prefix
  index?: number;
}

export interface Analysis {
  issues: Issue[];
  pathLength: number; // m (waypoint to waypoint)
  approach: number | null; // m from current robot position to the first waypoint
  bounds: { min: [number, number, number]; max: [number, number, number] } | null;
  /** How far the path swings around the robot base (deg), approach move included when known. */
  baseSweepDeg: number;
}

const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * @param robotTcp current tool pose [x,y,z,rx,ry,rz] (m / rad), when the robot is connected
 * @param limits changes to SAFE_LIMITS for this kind of job
 * @param robotQ current joint angles (rad), when the robot is connected: enables the joint-limit estimate
 */
export function analyzeTrajectory(points: Waypoint[], robotTcp?: number[] | null, robotQ?: number[] | null, limits: Partial<typeof SAFE_LIMITS> = {}): Analysis {
  const findings: Finding[] = [];
  const L = { ...SAFE_LIMITS, ...limits };
  const { maxStep } = L;

  if (points.length === 0) {
    return { issues: [{ severity: "error", message: "Add at least one waypoint", indexes: [] }], pathLength: 0, approach: null, bounds: null, baseSweepDeg: 0 };
  }

  points.forEach((p, i) => {
    const vals = [p.x, p.y, p.z, p.roll, p.pitch, p.yaw];
    if (vals.some((v) => !Number.isFinite(v))) {
      findings.push({ severity: "error", rule: "invalid", index: i, text: "missing or invalid value" });
      return;
    }
    if (!armReaches(p, rotationOf(p))) findings.push({ severity: "error", rule: "reach", index: i, text: "out of the arm's reach" });
    if (Math.hypot(p.x, p.y) < L.minRadius) findings.push({ severity: "error", rule: "base", index: i, text: `too close to the robot base (keep ≥ ${L.minRadius * 1000} mm horizontally)` });
    if (p.z < L.minZ) findings.push({ severity: "error", rule: "low", index: i, text: `below the table limit (Z ≥ ${L.minZ * 1000} mm)` });
    else if (L.tool && p.z + L.tool * new Vector3(0, 0, 1).applyQuaternion(rotationOf(p)).z < -1e-6) {
      findings.push({ severity: "error", rule: "tip", index: i, text: `the tip of the ${(L.tool * 1000).toFixed(0)} mm tool would be below the table` });
    }
    if (p.z > L.maxZ) findings.push({ severity: "error", rule: "high", index: i, text: `too high (Z ≤ ${L.maxZ * 1000} mm)` });
  });

  let pathLength = 0;
  for (let i = 1; i < points.length; i++) {
    const a = [points[i - 1].x, points[i - 1].y, points[i - 1].z];
    const b = [points[i].x, points[i].y, points[i].z];
    const d = dist(a, b);
    pathLength += d;
    if (d > maxStep) findings.push({ severity: "warning", rule: "step", index: i, text: `reached by a long straight move (> ${maxStep * 1000} mm). Consider points in between` });
    if (rotationAngle(points[i - 1], points[i]) > 0.35) findings.push({ severity: "warning", rule: "wrist", index: i, text: "large tool orientation change, the wrist will rotate" });
  }

  let approach: number | null = null;
  if (robotTcp && robotTcp.length >= 3) {
    approach = dist(robotTcp, [points[0].x, points[0].y, points[0].z]);
    if (approach > L.warnApproach) findings.push({ severity: "warning", rule: "approach", text: `The robot is ${(approach * 1000).toFixed(0)} mm from the first point, so its first move will be long` });
  }

  // --- Path checks: straight moves are executed as MoveL, so check the lines, not only the points ---
  for (let i = 1; i < points.length; i++) {
    const d = distToBaseAxis(points[i - 1], points[i]);
    if (d < L.minRadius && Math.hypot(points[i].x, points[i].y) >= L.minRadius && Math.hypot(points[i - 1].x, points[i - 1].y) >= L.minRadius) {
      findings.push({ severity: "error", rule: "segBase", index: i, text: `the straight move to this point passes ${(d * 1000).toFixed(0)} mm from the robot base axis (keep ≥ ${L.minRadius * 1000} mm)` });
    }
  }

  // Swing around the base: unwrap the azimuth of the tool along the whole path (approach included)
  const route: { x: number; y: number }[] = [];
  if (robotTcp && robotTcp.length >= 2) route.push({ x: robotTcp[0], y: robotTcp[1] });
  points.forEach((p) => route.push({ x: p.x, y: p.y }));
  let az = Math.atan2(route[0].y, route[0].x);
  let cum = 0, minCum = 0, maxCum = 0;
  let peakIndex = 0; // waypoint where the swing is furthest from the start
  for (let k = 1; k < route.length; k++) {
    const a = route[k - 1], b = route[k];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.01)); // sample every 10 mm
    for (let j = 1; j <= n; j++) {
      const x = a.x + ((b.x - a.x) * j) / n, y = a.y + ((b.y - a.y) * j) / n;
      if (Math.hypot(x, y) < 1e-3) continue;
      const next = Math.atan2(y, x);
      let dAz = next - az;
      if (dAz > Math.PI) dAz -= 2 * Math.PI;
      if (dAz < -Math.PI) dAz += 2 * Math.PI;
      cum += dAz;
      az = next;
      if (cum < minCum || cum > maxCum) peakIndex = robotTcp ? k - 1 : k;
      minCum = Math.min(minCum, cum);
      maxCum = Math.max(maxCum, cum);
    }
  }
  const deg = (r: number) => (r * 180) / Math.PI;
  const baseSweepDeg = deg(maxCum - minCum);
  if (baseSweepDeg > L.maxSweepDeg) {
    findings.push({ severity: "error", rule: "sweep", text: `The path goes ${baseSweepDeg.toFixed(0)}° around the robot. The base and wrist joints would reach their ±360° limit (protective stop). Keep the points on one side of the robot` });
  } else if (baseSweepDeg > L.warnSweepDeg) {
    findings.push({ severity: "warning", rule: "sweep", text: `The path swings ${baseSweepDeg.toFixed(0)}° around the robot. The base and last wrist joints turn as much` });
  }

  // With live joints: estimate where the base (J1) and last wrist (J6) joints will end up.
  // J1 follows the tool azimuth; J6 counter-rotates to keep the tool orientation.
  if (robotQ && robotQ.length === 6 && robotTcp) {
    const j1 = [deg(robotQ[0] + minCum), deg(robotQ[0] + maxCum)];
    const j6 = [deg(robotQ[5] - maxCum), deg(robotQ[5] - minCum)];
    const worst = Math.max(...j1.map(Math.abs), ...j6.map(Math.abs));
    if (worst > L.jointLimitDeg) {
      const joint = Math.max(...j1.map(Math.abs)) >= Math.max(...j6.map(Math.abs)) ? "base (J1)" : "wrist 3 (J6)";
      findings.push({ severity: "error", rule: "jointLimit", index: peakIndex, text: `the ${joint} joint would reach about ${worst.toFixed(0)}° (limit ±360°). Turn it back toward 0° in URSim before running, or keep the path on one side` });
    } else if (Math.abs(deg(robotQ[0])) > L.windUpWarnDeg || Math.abs(deg(robotQ[5])) > L.windUpWarnDeg) {
      findings.push({ severity: "warning", rule: "windUp", text: `The robot is wound up (base ${deg(robotQ[0]).toFixed(0)}°, wrist 3 ${deg(robotQ[5]).toFixed(0)}°). Moving it back toward 0° in URSim leaves more room` });
    }
  }

  const xs = points.map((p) => p.x), ys = points.map((p) => p.y), zs = points.map((p) => p.z);
  return {
    issues: groupFindings(findings),
    pathLength,
    approach,
    bounds: { min: [Math.min(...xs), Math.min(...ys), Math.min(...zs)], max: [Math.max(...xs), Math.max(...ys), Math.max(...zs)] },
    baseSweepDeg,
  };
}

/**
 * True angle (rad) between two tool orientations given as UR rotation vectors (roll/pitch/yaw fields).
 * Comparing the vectors directly is wrong near 180 deg (e.g. tool pointing down), where tiny rotations flip them.
 */
function rotationAngle(a: Waypoint, b: Waypoint): number {
  const quat = (w: Waypoint) => {
    const th = Math.hypot(w.roll, w.pitch, w.yaw);
    if (th < 1e-12) return [1, 0, 0, 0];
    const s = Math.sin(th / 2) / th;
    return [Math.cos(th / 2), w.roll * s, w.pitch * s, w.yaw * s];
  };
  const qa = quat(a), qb = quat(b);
  const dot = Math.abs(qa[0] * qb[0] + qa[1] * qb[1] + qa[2] * qb[2] + qa[3] * qb[3]);
  return 2 * Math.acos(Math.min(1, dot));
}

/** Shortest horizontal distance from the robot's base Z axis to the straight line a→b. */
function distToBaseAxis(a: Waypoint, b: Waypoint): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / L2)) : 0;
  return Math.hypot(a.x + t * dx, a.y + t * dy);
}

/** Merge identical problems on several points into one readable line. */
function groupFindings(findings: Finding[]): Issue[] {
  const groups = new Map<string, Finding[]>();
  for (const f of findings) {
    const key = `${f.severity}|${f.rule}`;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  return [...groups.values()].map((fs) => {
    const indexes = fs.map((f) => f.index).filter((i): i is number => i !== undefined);
    const prefix = indexes.length ? `${indexes.length === 1 ? "Point" : "Points"} ${formatRanges(indexes)}: ` : "";
    return { severity: fs[0].severity, message: prefix + fs[0].text, indexes };
  });
}

/** [0,1,2,5,7,8] -> "1–3, 6, 8–9" (1-based for display) */
function formatRanges(idx: number[]): string {
  const sorted = [...new Set(idx)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(j > i ? `${sorted[i] + 1}–${sorted[j] + 1}` : `${sorted[i] + 1}`);
    i = j;
  }
  return parts.join(", ");
}
