import { Line3, Matrix4, Quaternion, Vector3 } from "three";
import type { Waypoint } from "../trajectory/patterns";
import { MOVE_SPEED, TURN_SPEED } from "../trajectory/safety";
import { linkFrames, solveIK } from "./ik";
import { BASE_KEEP_OUT, MIN_ELBOW } from "./reach";
import { defaultPlace, facesRobot, facingRobot, fixtureHalf, partHalf, partTop, type PartConfig } from "./parts";
import { GUN_LENGTH, partMatrix, waypointQuaternion } from "./plan";

/** Where jobs are planned from: elbow up, gun pointing down, raised clear above the work area. */
export const HOME_JOINTS = [-1.607, -1.257, -1.961, -1.522, 1.6, -0.037];

export interface PathCheck {
  unreachable: number[]; // waypoints out of reach
  flips: number[]; // on the way to this waypoint a joint would have to spin too fast, or past its limit
  collisions: number[]; // arm or gun touches the part, the fixture or the floor on the way here
}
export const pathIsClear = (c: PathCheck) => !c.unreachable.length && !c.flips.length && !c.collisions.length;

/** Distance between checked poses (m; for turns, rad / 5). COARSE only sorts out bad plans quickly: it can step over a problem. */
export const COARSE = 0.04;
const FINE = 0.01;
const MARGIN = 0.008;
/** Changes to SAFE_LIMITS for paint jobs: passes are long on purpose, and the arm is checked in detail. */
export const PAINT_LIMITS = { maxStep: 0.5 };
/**
 * The wrist lines up with the forearm when sin(joint 5) is 0: joints 4 and 6 would then have to spin at once, and the
 * robot stops. Sampling can step right over that point, so keep a distance from it and never change sides.
 */
const WRIST_MARGIN = 0.12;
/** Top speed of each joint (rad/s), with some room to speed up and slow down. */
const JOINT_SPEED = [120, 120, 180, 180, 180, 180].map((d) => (d * 0.8 * Math.PI) / 180);
const JOINT_LIMIT = (350 * Math.PI) / 180; // the joints stop at 360
const v = () => new Vector3();

/**
 * What the arm must keep clear of, and what it carries: a part to paint, with the spray gun on the flange, or an empty
 * table and a tool of some length (m).
 */
export type Surroundings = PartConfig | { tool: number };
const isPart = (s: Surroundings): s is PartConfig => "kind" in s;

interface Body {
  p: Vector3;
  r: number;
  /** Moves with the wrist, so it can come close to the base. */
  own: boolean;
  /** Made to touch things on the table. */
  tip?: boolean;
}

/** Points along the arm and tool with the radius of the body around them (base frame). `tool`: its length, or null for the spray gun. */
function bodyPoints(q: number[], tool: number | null): Body[] {
  const F = linkFrames(q);
  const O = F.map((m) => v().setFromMatrixPosition(m));
  const side = v().setFromMatrixColumn(F[0], 2); // the arm links sit beside the joint axes
  const out: Body[] = [];
  const add = (a: Vector3, b: Vector3, r: number, own: boolean, tip = false) => {
    const n = Math.max(1, Math.ceil(a.distanceTo(b) / 0.03));
    for (let i = 0; i <= n; i++) out.push({ p: v().lerpVectors(a, b, i / n), r, own, tip });
  };
  add(O[0].clone().addScaledVector(side, 0.176), O[1].clone().addScaledVector(side, 0.176), 0.075, false);
  add(O[1].clone().addScaledVector(side, 0.04), O[2].clone().addScaledVector(side, 0.04), 0.06, false);
  add(O[2].clone().addScaledVector(side, 0.04), O[3], 0.055, true);
  add(O[3], O[4], 0.052, true);
  add(O[4], O[5], 0.048, true);
  const at = (x: number, y: number, z: number) => v().set(x, y, z).applyMatrix4(F[5]);
  if (tool !== null) {
    if (tool > 0) add(O[5], at(0, 0, tool), 0.03, true, true);
    return out;
  }
  add(O[5], at(0, 0, 0.12), 0.034, true);
  add(at(0, 0, 0.12), at(0, 0, GUN_LENGTH), 0.018, true);
  add(at(RESERVOIR[0], RESERVOIR[1], 0.03), at(RESERVOIR[0], RESERVOIR[1], 0.115), 0.028, true);
  return out;
}
/** Axis of the glue vessel beside the gun, flange frame (see components/robot/sprayGun). */
const RESERVOIR = [0.062, 0];

/** Free distance (m) around the arm and gun after the safety margin; negative = too close to the part, stand, floor or the arm itself. */
function freeSpace(around: Surroundings): (q: number[]) => number {
  if (!isPart(around)) {
    return (q) => {
      let free = Infinity;
      for (const { p, r, own, tip } of bodyPoints(q, around.tool)) {
        // A tool may touch the table, and a bare flange may come close to it
        free = Math.min(free, p.z - (tip ? 0 : own ? Math.min(r, 0.03) : r) + 1e-6);
        if (own && p.z < 0.3) free = Math.min(free, Math.hypot(p.x, p.y) - 0.1 - r); // robot base
      }
      return Math.min(free, selfClearance(q, around.tool));
    };
  }
  const part = around;
  const inv = partMatrix(part).invert();
  const S = part.size / 1000;
  const [hu, hv] = partHalf(part.kind).map((x) => x * S);
  const [fw, fh] = fixtureHalf(part);
  const top = partTop(part.kind) * S;
  const local = v();
  const boxDist = (p: Vector3, hx: number, hy: number, z0: number, z1: number) =>
    Math.hypot(Math.max(0, Math.abs(p.x) - hx), Math.max(0, Math.abs(p.y) - hy), Math.max(0, z0 - p.z, p.z - z1));
  return (q) => {
    let free = Infinity;
    for (const { p, r, own } of bodyPoints(q, null)) {
      free = Math.min(free, p.z - r); // floor
      if (own && p.z < 0.3) free = Math.min(free, Math.hypot(p.x, p.y) - 0.1 - r); // robot base
      if (p.z < part.z) free = Math.min(free, Math.hypot(p.x - part.x, p.y - part.y) - 0.038 - r - MARGIN); // pedestal
      local.copy(p).applyMatrix4(inv);
      free = Math.min(free, boxDist(local, hu, hv, 0, top) - r - MARGIN, boxDist(local, fw, fh, -0.015, 0) - r - MARGIN);
    }
    return Math.min(free, selfClearance(q, null));
  };
}
export const bodyClearance = (around: Surroundings, q: number[]) => freeSpace(around)(q);

/** Free distance between the wrist with its tool and the two long arm links. */
function selfClearance(q: number[], length: number | null): number {
  const F = linkFrames(q), O = F.map((m) => v().setFromMatrixPosition(m));
  const side = v().setFromMatrixColumn(F[0], 2);
  const beside = (p: Vector3, d: number) => p.clone().addScaledVector(side, d);
  const links = [
    { line: new Line3(beside(v().set(0, 0, O[0].z), 0.176), beside(O[1], 0.176)), r: 0.075 },
    // The last part of the forearm carries the wrist, so it cannot be hit by it
    { line: new Line3(beside(O[1], 0.04), beside(O[1].clone().lerp(O[2], 0.72), 0.04)), r: 0.06 },
  ];
  const tool = (length === null ? [0.05, 0.12, GUN_LENGTH] : [length / 2, length]).map((z) => v().set(0, 0, z).applyMatrix4(F[5]));
  const vessel = (length === null ? [0.03, 0.115] : []).map((z) => v().set(RESERVOIR[0], RESERVOIR[1], z).applyMatrix4(F[5]));
  const near = v();
  let free = Infinity;
  for (const [p, r] of [[O[4], 0.05], [O[5], 0.048], ...tool.map((t) => [t, 0.03]), ...vessel.map((t) => [t, 0.028])] as [Vector3, number][]) {
    for (const l of links) free = Math.min(free, l.line.closestPointToPoint(p, true, near).distanceTo(p) - r - l.r);
  }
  return free;
}

/**
 * Follows the robot's straight moves and looks for reach, flip and collision problems. The arm keeps its shape
 * (wrist above or below the gun) during straight moves, so the path is followed from `start`, first move included.
 */
export function checkPath(around: Surroundings, waypoints: Waypoint[], start: number[] = HOME_JOINTS, step = FINE): PathCheck {
  const res: PathCheck = { unreachable: [], flips: [], collisions: [] };
  const space = freeSpace(around);
  const hits = (q: number[]) => space(q) < 0;

  const from = linkFrames(start)[5];
  const P = [v().setFromMatrixPosition(from), ...waypoints.map((w) => new Vector3(w.x, w.y, w.z))];
  const Q = [new Quaternion().setFromRotationMatrix(from), ...waypoints.map((w) => waypointQuaternion(w))];
  const pos = v(), quat = new Quaternion(), one = new Vector3(1, 1, 1), T = new Matrix4();
  let q = start;
  for (let i = 1; i < P.length; i++) {
    const a = i - 1;
    const n = Math.max(1, Math.ceil(P[i].distanceTo(P[a]) / step), Math.ceil(Q[i].angleTo(Q[a]) / (step * 5)));
    const dt = Math.max(P[i].distanceTo(P[a]) / MOVE_SPEED, Q[i].angleTo(Q[a]) / TURN_SPEED) / n; // s per step
    let bad = false, flip = false, hit = false;
    for (let k = 1; k <= n; k++) {
      pos.lerpVectors(P[a], P[i], k / n);
      // The first move starts wherever the robot is, so only the job itself is held to the limits
      if (a && Math.hypot(pos.x, pos.y) < BASE_KEEP_OUT) bad = true;
      const s = solveIK(T.compose(pos, quat.slerpQuaternions(Q[a], Q[i], k / n), one), q);
      if (!s) {
        bad = true;
        continue;
      }
      if (a && Math.abs(s[2]) < MIN_ELBOW) bad = true;
      const wrist = Math.sin(s[4]);
      if (Math.abs(wrist) < WRIST_MARGIN || wrist * Math.sin(q[4]) < 0) flip = true;
      if (a && s.some((x, j) => Math.abs(x - q[j]) > JOINT_SPEED[j] * dt + 1e-6)) flip = true;
      if (s.some((x, j) => Math.abs(x - q[j]) > 0.9 || Math.abs(x) > JOINT_LIMIT)) flip = true;
      q = s;
      hit ||= hits(q);
    }
    if (bad) res.unreachable.push(a);
    if (flip) res.flips.push(a);
    if (hit) res.collisions.push(a);
  }
  return res;
}

/**
 * A place (and turn) where the arm can do the whole job, or null. Tries the known good place first, then the
 * nearest one, keeping the current turn if possible.
 * @param build plans the job for a candidate placement
 */
export function findPlace<P extends { waypoints: Waypoint[] }>(part: PartConfig, build: (p: PartConfig) => P, accept: (plan: P) => boolean): PartConfig | null {
  const spots: { p: PartConfig; cost: number }[] = [];
  for (const turn of [0, 180, 90, -90]) {
    for (let x = -0.4; x <= 0.401; x += 0.1) for (let y = -0.9; y <= -0.349; y += 0.05) {
      const at = { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
      // A front that looks at the robot keeps doing so
      const base = facesRobot(part) ? facingRobot(at.x, at.y) : part.rotation;
      const rotation = turn ? ((base + turn + 540) % 360) - 180 : base;
      const p = { ...part, ...at, rotation };
      spots.push({ p, cost: Math.hypot(p.x - part.x, p.y - part.y) + (turn ? 1 + Math.abs(turn) / 180 : 0) });
    }
  }
  spots.sort((a, b) => a.cost - b.cost);
  const home = defaultPlace(part.mount ?? "flat");
  const good = { ...part, ...home, rotation: facesRobot(part) ? facingRobot(home.x, home.y) : part.rotation };
  spots.unshift({ p: { ...good, z: part.z }, cost: 0 }, { p: good, cost: 0 });
  const stop = performance.now() + 1500; // stay responsive
  for (const { p } of spots) {
    const plan = build(p);
    if (accept(plan) && pathIsClear(checkPath(p, plan.waypoints))) return p;
    if (performance.now() > stop) break;
  }
  return null;
}
