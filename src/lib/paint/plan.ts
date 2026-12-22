import { Matrix4, Quaternion, Vector3 } from "three";
import { TOOL_DOWN, type Waypoint } from "../trajectory/patterns";
import { MOVE_SPEED, SAFE_LIMITS, TURN_SPEED } from "../trajectory/safety";
import { checkPath, COARSE, HOME_JOINTS, pathIsClear, type PathCheck } from "./clearance";
import { reachZone, type ReachRing } from "./reach";
import {
  alongAxis, edgeAt, FACES, fixtureHalf, isRound, MAIN, oppositeSides, partGuide, partHalf, partHeight, sideDepth, sideGuide, sideHalf,
  sideNormal2, sideTop, type Face, type PartConfig,
} from "./parts";

/** Flange to nozzle tip of the spray gun (m). Must match the real tool. */
export const GUN_LENGTH = 0.17;
/** Share of the sprayed glue that lands; the rest stays in the air as mist (typical air spray). */
export const TRANSFER_EFFICIENCY = 0.8;

export interface GunConfig {
  standoff: number; // mm - nozzle to surface
  fan: number; // deg - full cone angle
  flow: number; // mL/min
  target: number; // µm - wanted wet film thickness
  color: string;
}
export const DEFAULT_GUN: GunConfig = { standoff: 120, fan: 24, flow: 22, target: 120, color: "#f59e0b" };

/**
 * Point on the part, divided by the part size: (x, y) on the MAIN face, or (position along the side, height, face) on a side.
 */
export type StrokePoint = [number, number] | [number, number, Face];
/** A gun-on pass. It may run over the edge from one face to the other. */
export type Stroke = StrokePoint[];
export const faceOf = (p: StrokePoint): Face => p[2] ?? MAIN;
export const usedFaces = (strokes: Stroke[]): Face[] =>
  FACES.filter((f) => strokes.some((s) => s.length > 1 && s.some((p) => faceOf(p) === f)));

/** Stored with the trajectory. `spray[i]` = the gun is on while moving to waypoint i. */
export interface PaintJob {
  version: 1;
  part: PartConfig;
  gun: GunConfig;
  strokes: Stroke[];
  spray: boolean[];
}

export interface PaintPlan {
  waypoints: Waypoint[];
  spray: boolean[];
  lean: Partial<Record<Face, number>>; // deg - how far the gun is tipped from square, per side
  blocked: Face[]; // faces the arm cannot paint where the part is now
}

const LIFT = 0.05; // m - extra height for travel moves with the gun off
const HOP = 0.09; // m - strokes closer than this are joined without lifting

const OVERLAP = 0.4; // of the spot, between neighbouring passes

/** Flow (mL/min) that gives the target thickness with the automatic passes at the robot's speed. */
export function recommendedFlow(g: GunConfig): number {
  const pitch = spotDiameter(g) * (1 - OVERLAP); // mm
  const mm3PerS = (g.target / 1000) * pitch * MOVE_SPEED * 1000;
  return Math.max(1, Math.round((mm3PerS / TRANSFER_EFFICIENCY) * 0.06));
}

export const spotDiameter = (g: GunConfig) => 2 * g.standoff * Math.tan((g.fan * Math.PI) / 360); // mm

/** Part frame -> robot base frame. Standing parts rest on the lower edge of their back plate. */
export function partMatrix(p: PartConfig): Matrix4 {
  const M = new Matrix4().makeRotationZ((p.rotation * Math.PI) / 180);
  if (p.mount !== "upright") return M.setPosition(p.x, p.y, p.z);
  return M.multiply(new Matrix4().makeRotationX(Math.PI / 2)).setPosition(p.x, p.y, p.z + fixtureHalf(p)[1]);
}

export function waypointQuaternion(w: Waypoint, out = new Quaternion()): Quaternion {
  const angle = Math.hypot(w.roll, w.pitch, w.yaw);
  if (angle < 1e-9) return out.identity();
  return out.setFromAxisAngle(new Vector3(w.roll, w.pitch, w.yaw).divideScalar(angle), angle);
}

const DOWN = new Quaternion().setFromAxisAngle(
  new Vector3(TOOL_DOWN.rx, TOOL_DOWN.ry, TOOL_DOWN.rz).normalize(),
  Math.hypot(TOOL_DOWN.rx, TOOL_DOWN.ry, TOOL_DOWN.rz)
);

/** Point on the gliding surface and its outward normal, part frame (point in fractions of the size). */
export function guidePoint(part: PartConfig, p: StrokePoint): { at: Vector3; n: Vector3 } {
  const f = faceOf(p);
  if (f === MAIN) {
    const g = partGuide(part.kind, p[0], p[1]);
    return { at: new Vector3(p[0], p[1], g.h), n: new Vector3(...g.n) };
  }
  const n = sideNormal2(part, f);
  return { at: sidePoint(part, f, p[0], sideGuide(part.kind, p[0], p[1], n), p[1]), n: new Vector3(n[0], n[1], 0) };
}
/** Part frame position from side coordinates: along the side, distance out, height. */
export function sidePoint(part: PartConfig, f: Face, along: number, out: number, h: number): Vector3 {
  const n = sideNormal2(part, f), a = alongAxis(f);
  return new Vector3(a[0] * along + n[0] * out, a[1] * along + n[1] * out, h);
}

/** How the gun is held; free choices, used to keep the arm clear of the part. */
interface Grip {
  lean: Partial<Record<Face, number>>; // rad - on each side, gun tipped from square towards the MAIN face
  /**
   * rad - on the way to and from each side, gun tipped across the turn. When the gun lines up with the arm's wrist axis,
   * the wrist would have to spin half a turn at once; tipping takes the gun round that direction.
   */
  tip: Partial<Record<Face, number>>;
  follow: number; // 0..1 - how much the gun tilts with a curved MAIN face; less keeps the arm off the floor
  spin: number; // rad - gun turned around its own axis
  corner: number | null; // rad - tip while swinging straight round corners between sides; null = go over MAIN instead
}

/** Flange waypoint with the nozzle `standoff` (+ lift) away from `at`, pointing against `n` (robot base frame). */
function gunWaypoint(at: Vector3, n: Vector3, gun: GunConfig, lift: number, spin: number): Waypoint {
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), n).multiply(DOWN);
  if (spin) q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), spin));
  const axis = new Vector3(0, 0, 1).applyQuaternion(q); // where the gun points
  const p = at.clone().addScaledVector(axis, -(gun.standoff / 1000 + GUN_LENGTH + lift));
  if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  const angle = 2 * Math.acos(Math.min(1, q.w));
  const k = angle / (Math.sin(angle / 2) || 1);
  const r = (x: number, d: number) => Math.round(x * d) / d;
  return { x: r(p.x, 1e4), y: r(p.y, 1e4), z: r(p.z, 1e4), roll: r(q.x * k, 1e5), pitch: r(q.y * k, 1e5), yaw: r(q.z * k, 1e5) };
}

/** Where side `f` meets the MAIN face at `along`, as seen from the side or from MAIN. */
export function edgePoint(part: PartConfig, along: number, f: Face, seenFrom: "side" | "main"): StrokePoint {
  const n = sideNormal2(part, f), half = sideHalf(part.kind, n);
  const x = Math.max(-half, Math.min(half, along));
  if (seenFrom === "side") return [x, sideTop(part.kind), f];
  const at = sidePoint(part, f, x, edgeAt(part.kind, x, n), 0);
  return [at.x, at.y];
}
/** Position along side `f` that is closest to a point on any face. */
function alongOf(part: PartConfig, p: StrokePoint, f: Face): number {
  const { at } = guidePoint(part, p), a = alongAxis(f);
  return at.x * a[0] + at.y * a[1];
}
/** Upright corner between two neighbouring sides, seen from the first. */
export function cornerPoint(part: PartConfig, from: Face, to: Face, h: number): StrokePoint {
  const a = alongAxis(from), n = sideNormal2(part, to);
  return [(a[0] * n[0] + a[1] * n[1]) * sideHalf(part.kind, sideNormal2(part, from)), h, from];
}
/** Points where a line leaves one face and enters the next, along the surface. */
export function surfaceCrossing(part: PartConfig, a: StrokePoint, b: StrokePoint): StrokePoint[] {
  const f = faceOf(a), t = faceOf(b);
  if (f === t) return [];
  if (f === MAIN) return [edgePoint(part, alongOf(part, a, t), t, "main"), edgePoint(part, alongOf(part, a, t), t, "side")];
  if (t === MAIN) return [edgePoint(part, a[0], f, "side"), edgePoint(part, a[0], f, "main")];
  if (!oppositeSides(f, t)) return [cornerPoint(part, f, t, a[1]), cornerPoint(part, t, f, b[1])];
  return [edgePoint(part, a[0], f, "side"), edgePoint(part, a[0], f, "main"), edgePoint(part, b[0], t, "main"), edgePoint(part, b[0], t, "side")];
}

/** Drops points that lie on the line between their neighbours (Ramer-Douglas-Peucker), face by face. */
export function simplify(pts: Stroke, tolerance: number): Stroke {
  if (pts.length < 3) return pts;
  const turn = pts.findIndex((p, i) => i > 0 && faceOf(p) !== faceOf(pts[i - 1]));
  if (turn > 0) return [...simplify(pts.slice(0, turn), tolerance), ...simplify(pts.slice(turn), tolerance)];
  const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
  const L = Math.hypot(bx - ax, by - ay);
  let worst = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i];
    const dist = L < 1e-9 ? Math.hypot(x - ax, y - ay) : Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / L;
    if (dist > worst) [worst, at] = [dist, i];
  }
  if (worst <= tolerance) return [pts[0], pts[pts.length - 1]];
  return [...simplify(pts.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(pts.slice(at), tolerance)];
}

/** Adds points where the surface curves, so straight robot moves keep following it. */
function followCurve(part: PartConfig, s: Stroke): Stroke {
  const out: Stroke = [s[0]];
  for (let i = 1; i < s.length; i++) {
    const a = s[i - 1], b = s[i];
    if (faceOf(a) !== faceOf(b)) {
      out.push(b);
      continue;
    }
    const turn = guidePoint(part, a).n.angleTo(guidePoint(part, b).n) / 0.2;
    const arc = faceOf(a) !== MAIN && isRound(part.kind) ? Math.abs(b[0] - a[0]) / 0.09 : 0; // round the rim
    const n = Math.max(1, Math.ceil(turn), Math.ceil(arc));
    for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, faceOf(b)]);
  }
  return out;
}

function planWith(part: PartConfig, gun: GunConfig, strokes: Stroke[], grip: Grip): Pick<PaintPlan, "waypoints" | "spray"> {
  const waypoints: Waypoint[] = [];
  const spray: boolean[] = [];
  const M = partMatrix(part);
  const S = part.size / 1000;
  const main = new Vector3(0, 0, 1);

  /** Aim point and gun direction in the robot base frame. */
  const aim = (p: StrokePoint) => {
    const g = guidePoint(part, p), lean = grip.lean[faceOf(p)] ?? 0;
    if (faceOf(p) === MAIN && grip.follow < 1) g.n.lerp(main, 1 - grip.follow).normalize();
    if (lean) g.n.multiplyScalar(Math.cos(lean)).addScaledVector(main, Math.sin(lean));
    return { at: g.at.multiplyScalar(S).applyMatrix4(M), n: g.n.transformDirection(M) };
  };
  const go = (at: Vector3, n: Vector3, on: boolean, lift: number) => {
    const w = gunWaypoint(at, n, gun, lift, grip.spin);
    const l = waypoints[waypoints.length - 1];
    if (l && Math.hypot(w.x - l.x, w.y - l.y, w.z - l.z) < 0.0005 && waypointQuaternion(w).angleTo(waypointQuaternion(l)) < 1e-3) return;
    waypoints.push(w);
    spray.push(on);
  };
  const push = (p: StrokePoint, on: boolean, lift = 0) => {
    const g = aim(p);
    go(g.at, g.n, on, lift);
  };
  /** Swings the gun round an edge on an arc. The gun is off while it turns. */
  const swing = (A: StrokePoint, B: StrokePoint, lift: number, tip = 0) => {
    const a = aim(A), b = aim(B);
    const n = Math.max(1, Math.ceil(a.n.angleTo(b.n) / 0.27));
    const turn = new Quaternion().setFromUnitVectors(a.n, b.n), partial = new Quaternion();
    // Same direction there and back, so that the wrist unwinds again
    const across = a.n.clone().cross(b.n).normalize().multiplyScalar(faceOf(A) < faceOf(B) ? 1 : -1);
    for (let k = tip ? 0 : 1; k <= n; k++) {
      const dir = a.n.clone().applyQuaternion(partial.identity().slerp(turn, k / n));
      go(a.at.clone().lerp(b.at, k / n), dir.multiplyScalar(Math.cos(tip)).addScaledVector(across, Math.sin(tip)), false, lift);
    }
    if (tip) go(b.at, b.n, false, lift);
  };
  /** Moves the gun from one face to another; sprays up to the edge when `on`. */
  const cross = (from: StrokePoint, to: StrokePoint, on: boolean, lift: number) => {
    const f = faceOf(from), t = faceOf(to);
    if (f !== MAIN && t !== MAIN && grip.corner !== null && !oppositeSides(f, t)) {
      push(cornerPoint(part, f, t, from[1]), on, lift);
      return swing(cornerPoint(part, f, t, from[1]), cornerPoint(part, t, f, to[1]), lift, grip.corner);
    }
    if (f !== MAIN) {
      push(edgePoint(part, from[0], f, "side"), on && t === MAIN, lift);
      swing(edgePoint(part, from[0], f, "side"), edgePoint(part, from[0], f, "main"), lift, grip.tip[f]);
    }
    if (t !== MAIN) {
      const along = f === MAIN ? alongOf(part, from, t) : to[0];
      push(edgePoint(part, along, t, "main"), on && f === MAIN, f === MAIN ? lift : LIFT);
      swing(edgePoint(part, along, t, "main"), edgePoint(part, along, t, "side"), lift, grip.tip[t]);
    }
  };

  let last: StrokePoint | null = null;
  for (const raw of strokes) {
    if (raw.length < 2) continue;
    const s = followCurve(part, raw);
    const start = s[0];
    if (!last && faceOf(start) !== MAIN) {
      // Every job starts and ends in front of the MAIN face, where the arm has room
      const e = edgePoint(part, start[0], faceOf(start), "main");
      push(e, false, LIFT);
      last = e;
    }
    if (last && faceOf(last) !== faceOf(start)) {
      push(last, false, LIFT);
      cross(last, start, false, LIFT);
      push(start, false, LIFT);
    } else {
      const gap = last ? Math.hypot(start[0] - last[0], start[1] - last[1]) * S : Infinity;
      if (gap > HOP) {
        if (last) push(last, false, LIFT);
        push(start, false, LIFT);
      }
    }
    push(start, false);
    for (let i = 1; i < s.length; i++) {
      if (faceOf(s[i]) !== faceOf(s[i - 1])) cross(s[i - 1], s[i], true, 0);
      push(s[i], true);
    }
    last = s[s.length - 1];
  }
  if (last) {
    push(last, false, LIFT);
    if (faceOf(last) !== MAIN) cross(last, edgePoint(part, last[0], faceOf(last), "main"), false, LIFT);
  }
  return { waypoints, spray };
}

const rad = (d: number) => (d * Math.PI) / 180;
const LEANS = [0, 15, 30, 45, 55];
const TIPS = [0, 25, -25, 40, -40];
const SPINS = [0, 180, 90, -90];

/**
 * Where these sides of the part can be painted with the part turned as it is now (seen from the robot).
 * The gun must fit between the arm and the part, so it matters which way each side looks.
 */
export function paintZone(part: PartConfig, gun: GunConfig, faces: Face[]): ReachRing[] {
  const M = partMatrix(part);
  const toRobot = new Matrix4().makeRotationZ(-Math.atan2(part.y, part.x));
  const main = new Vector3(0, 0, 1);
  const aims = [MAIN as Face, ...faces.filter((f) => f !== MAIN)].map((f) => {
    if (f === MAIN) return [main.clone().transformDirection(M).transformDirection(toRobot).negate()];
    const [x, y] = sideNormal2(part, f);
    return LEANS.map((l) =>
      new Vector3(x, y, 0).multiplyScalar(Math.cos(rad(l))).addScaledVector(main, Math.sin(rad(l))).transformDirection(M).transformDirection(toRobot).negate()
    );
  });
  return reachZone({ aims, length: GUN_LENGTH + gun.standoff / 1000 + LIFT, minZ: SAFE_LIMITS.minZ, maxZ: SAFE_LIMITS.maxZ });
}

/** The strokes without the parts that lie on `faces`. */
export const withoutFaces = (strokes: Stroke[], faces: Face[]): Stroke[] =>
  usedFaces(strokes).filter((f) => !faces.includes(f)).flatMap((f) => onFace(strokes, f));

/** The pieces of the strokes that lie on one face. */
function onFace(strokes: Stroke[], f: Face): Stroke[] {
  const out: Stroke[] = [];
  for (const s of strokes) {
    let run: Stroke = [];
    for (const p of [...s, null]) {
      if (p && faceOf(p) === f) run.push(p);
      else if (run.length) {
        out.push(run.length > 1 ? run : [run[0], [run[0][0] + 0.002, run[0][1], f]]);
        run = [];
      }
    }
  }
  return out;
}

/**
 * Turns the strokes drawn on the part into robot waypoints with gun on/off flags. On every side the gun is held as
 * square to the surface as the arm allows without touching anything or spinning its wrist. The sides are independent of each other,
 * because the arm always comes from the MAIN face.
 */
export function buildPlan(part: PartConfig, gun: GunConfig, strokes: Stroke[]): PaintPlan {
  const faces = usedFaces(strokes);
  const pieces = faces.map((f) => onFace(strokes, f));
  const check = (waypoints: Waypoint[]): PathCheck => {
    const quick = checkPath(part, waypoints, HOME_JOINTS, COARSE);
    return pathIsClear(quick) ? checkPath(part, waypoints) : quick;
  };
  type Angles = Partial<Record<Face, number>>;
  let best: { lean: Angles; tip: Angles; follow: number; spin: number; blocked: Face[] } | null = null;
  const follows = part.kind === "pipe" ? [1, 0.5, 0] : [1];
  const holds = SPINS.flatMap((spin) => follows.map((follow) => ({ follow, spin })));
  for (const { follow, spin } of holds) {
    const lean: Angles = {}, tip: Angles = {};
    const blocked: Face[] = [];
    faces.forEach((f, i) => {
      let least = Infinity;
      for (const l of f === MAIN ? [0] : LEANS) {
        for (const t of f === MAIN ? [0] : TIPS) {
          const grip: Grip = { lean: { [f]: rad(l) }, tip: { [f]: rad(t) }, follow, spin: rad(spin), corner: null };
          const c = check(planWith(part, gun, pieces[i], grip).waypoints);
          const bad = c.unreachable.length + c.flips.length + c.collisions.length;
          if (bad < least) [least, lean[f], tip[f]] = [bad, l, t];
          if (!bad) break;
          if (!t && !c.flips.length) break; // tipping only helps the wrist
        }
        if (!least) break;
      }
      if (least > 0) blocked.push(f);
    });
    if (!best || blocked.length < best.blocked.length) best = { lean, tip, follow, spin, blocked };
    if (!blocked.length) break;
  }
  const { lean, tip, follow, spin, blocked } = best!;
  const inRad = (a: Angles): Angles => Object.fromEntries(Object.entries(a).map(([f, d]) => [f, rad(d)]));
  const grip = { lean: inRad(lean), tip: inRad(tip), follow, spin: rad(spin) };
  if (!blocked.length) {
    // The sides work one by one. Together the gun may enter a side elsewhere, so other ways of turning are tried too
    const tips = [grip.tip, ...TIPS.slice(1).map((t) => Object.fromEntries(faces.map((f) => [f, rad(t)])) as Angles)];
    for (const tip of tips) {
      for (const corner of [...TIPS.map(rad), null]) {
        const whole = planWith(part, gun, strokes, { ...grip, tip, corner });
        if (pathIsClear(check(whole.waypoints))) return { ...whole, lean, blocked };
      }
    }
  }
  return { ...planWith(part, gun, strokes, { ...grip, corner: null }), lean, blocked };
}

/** Back-and-forth passes covering whole faces, gun off where there is nothing to paint. */
export function autoCover(part: PartConfig, gun: GunConfig, faces: Face[] = [MAIN], overlap = OVERLAP): Stroke[] {
  const spot = spotDiameter(gun) / part.size;
  const lead = Math.min(0.06, spot * 0.25); // start and stop just outside the part
  const reach = spot * 0.2; // a row also counts material this close beside it
  const top = sideTop(part.kind);

  const rows = (face: Face, lean: number): Stroke[] => {
    const n2 = sideNormal2(part, face);
    const [hu, hv] = partHalf(part.kind);
    const half = face === MAIN ? hu : sideHalf(part.kind, n2);
    // MAIN sweeps towards the front edge; sides go down from the edge
    const dir = sideNormal2(part, 1)[1];
    const [from, to] = face === MAIN ? [-dir * hv, dir * hv] : [top, 0];
    const solid = (a: number, w: number) => (face === MAIN ? partHeight(part.kind, a, w) : sideDepth(part.kind, a, w, n2)) !== null;
    // Surfaces that turn away from the gun catch less glue, so they get closer passes
    const curved = face !== MAIN && (isRound(part.kind) || (part.kind === "pipe" && n2[1] !== 0));
    const pitch = spot * (1 - overlap) * Math.cos(rad(lean)) * (curved ? 0.8 : 1);
    const span = Math.abs(to - from);
    const n = span < 0.35 * pitch ? 1 : Math.max(2, Math.ceil(span / pitch) + 1);
    const out: Stroke[] = [];
    for (let r = 0; r < n; r++) {
      const w = n === 1 ? (from + to) / 2 : from + ((to - from) * r) / (n - 1);
      let min = Infinity, max = -Infinity;
      for (let i = 0; i <= 200; i++) {
        const a = -half + (2 * half * i) / 200;
        if (solid(a, w) || solid(a, w - reach) || solid(a, w + reach)) {
          min = Math.min(min, a);
          max = Math.max(max, a);
        }
      }
      if (min > max) continue;
      const row: Stroke = face === MAIN ? [[min - lead, w], [max + lead, w]] : [[min - lead, w, face], [max + lead, w, face]];
      out.push(out.length % 2 ? row.reverse() : row);
    }
    return out;
  };
  // Front, then round the part: neighbouring sides follow each other
  const order = ([MAIN, 1, 3, 2, 4] as Face[]).filter((f) => faces.includes(f));
  const first = order.flatMap((f) => rows(f, 0));
  if (order.every((f) => f === MAIN)) return first;
  const { lean } = buildPlan(part, gun, first);
  return order.flatMap((f) => rows(f, lean[f] ?? 0));
}

export interface TimedPlan {
  /** Pose and gun state at time t (s). */
  at(t: number): { position: Vector3; quaternion: Quaternion; spraying: boolean };
  duration: number;
  /** Seconds with the gun on. */
  sprayS: number;
}

/** Same speed as the robot program, so simulated time and glue match a real run. */
export function timePlan(plan: Pick<PaintPlan, "waypoints" | "spray">, speed = MOVE_SPEED): TimedPlan {
  const P = plan.waypoints.map((w) => new Vector3(w.x, w.y, w.z));
  const Q = plan.waypoints.map((w) => waypointQuaternion(w));
  const T = [0];
  for (let i = 1; i < P.length; i++) {
    T.push(T[i - 1] + Math.max(P[i].distanceTo(P[i - 1]) / speed, Q[i].angleTo(Q[i - 1]) / TURN_SPEED, 1e-4));
  }
  const duration = T[T.length - 1] ?? 0;
  const position = new Vector3(), quaternion = new Quaternion();
  return {
    duration,
    sprayS: T.reduce((s, t, i) => (i && plan.spray[i] ? s + t - T[i - 1] : s), 0),
    at(t) {
      let lo = 1, hi = T.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (T[mid] < t) lo = mid + 1;
        else hi = mid;
      }
      const i = Math.min(lo, T.length - 1);
      if (i < 1) return { position: position.copy(P[0]), quaternion: quaternion.copy(Q[0]), spraying: false };
      const k = Math.max(0, Math.min(1, (t - T[i - 1]) / (T[i] - T[i - 1])));
      return {
        position: position.lerpVectors(P[i - 1], P[i], k),
        quaternion: quaternion.slerpQuaternions(Q[i - 1], Q[i], k),
        spraying: plan.spray[i] && t < duration,
      };
    },
  };
}

/** Litres of glue one run of a saved paint job takes from the tank. */
export const glueNeeded = (waypoints: Waypoint[], job: Pick<PaintJob, "spray" | "gun">) =>
  ((timePlan({ waypoints, spray: job.spray }).sprayS / 60) * job.gun.flow) / 1000;
