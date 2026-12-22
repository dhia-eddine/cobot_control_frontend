import { Matrix4, Quaternion, Vector3 } from "three";
import { solveIK } from "./ik";

/**
 * How far the arm really gets. This depends on where the tool points and on the height, so it is worked out from the
 * arm's own geometry (UR10e) instead of a fixed distance.
 */

/** The elbow stays bent at least this much (rad): a straight arm cannot follow a line, and the robot would stop. */
export const MIN_ELBOW = (20 * Math.PI) / 180;
/** The flange stays this far from the axis of the base (m). */
export const BASE_KEEP_OUT = 0.25;

const ONE = new Vector3(1, 1, 1);
const Z = new Vector3(0, 0, 1);

/** Whether the flange can be at `at` with the tool turned like `q` (base frame, metres). */
export function armReaches(at: { x: number; y: number; z: number }, q: Quaternion): boolean {
  const az = Math.atan2(at.y, at.x);
  // Elbow up, turned towards the point
  const s = solveIK(new Matrix4().compose(new Vector3(at.x, at.y, at.z), q, ONE), [az, -1.257, -1.961, -1.522, 1.6, 0]);
  return !!s && Math.abs(s[2]) >= MIN_ELBOW;
}

/** Tool orientation of a waypoint (UR rotation vector). */
export function rotationOf(w: { roll: number; pitch: number; yaw: number }): Quaternion {
  const angle = Math.hypot(w.roll, w.pitch, w.yaw);
  if (angle < 1e-9) return new Quaternion();
  return new Quaternion().setFromAxisAngle(new Vector3(w.roll, w.pitch, w.yaw).divideScalar(angle), angle);
}

export interface ReachRing {
  z: number;
  min: number;
  max: number;
}
export interface ReachNeed {
  /**
   * Directions the tool must be able to point in, one entry per side to paint, each with its alternatives.
   * Seen from the robot: x = away from it, y = to its left, z = up.
   */
  aims: Vector3[][];
  /** From the flange to the point that is worked on (m). */
  length: number;
  minZ: number; // limits for the flange (m)
  maxZ: number;
}

/** The space where a point can be worked on from all wanted directions, as rings around the base. */
export function reachZone({ aims, length, minZ, maxZ }: ReachNeed): ReachRing[] {
  const ways = aims.map((side) => side.map((d) => ({ d, q: new Quaternion().setFromUnitVectors(Z, d) })));
  const ok = (r: number, z: number) =>
    ways.every((side) =>
      side.some(({ d, q }) => {
        const at = { x: r - d.x * length, y: -d.y * length, z: z - d.z * length };
        return at.z >= minZ - 1e-6 && at.z <= maxZ + 1e-6 && Math.hypot(at.x, at.y) >= BASE_KEEP_OUT && armReaches(at, q);
      })
    );
  /** The limit between a radius that works and one that does not. */
  const edge = (good: number, bad: number, z: number) => {
    for (let i = 0; i < 5; i++) {
      const mid = (good + bad) / 2;
      if (ok(mid, z)) good = mid;
      else bad = mid;
    }
    return good;
  };
  const STEP = 0.05;
  const rings: ReachRing[] = [];
  for (let k = 0; k <= 28; k++) {
    const z = k * 0.05;
    let r = 1.75;
    while (r > 0 && !ok(r, z)) r -= STEP;
    if (r <= 0) {
      if (rings.length) break; // above the zone
      continue;
    }
    const max = edge(r, r + STEP, z);
    while (r - STEP > 0 && ok(r - STEP, z)) r -= STEP;
    rings.push({ z, min: edge(r, Math.max(0, r - STEP), z), max });
  }
  return rings;
}
