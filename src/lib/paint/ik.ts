import { Matrix4, Vector3 } from "three";

/** UR10e DH parameters (Universal Robots, "DH parameters for calculations of kinematics"). */
export const UR10E_DH = {
  d: [0.1807, 0, 0, 0.17415, 0.11985, 0.11655],
  a: [0, -0.6127, -0.57155, 0, 0, 0],
  alpha: [Math.PI / 2, 0, 0, Math.PI / 2, -Math.PI / 2, 0],
};
const { d, a, alpha } = UR10E_DH;

function link(i: number, q: number): Matrix4 {
  const c = Math.cos(q), s = Math.sin(q), ca = Math.cos(alpha[i]), sa = Math.sin(alpha[i]);
  return new Matrix4().set(c, -s * ca, s * sa, a[i] * c, s, c * ca, -c * sa, a[i] * s, 0, sa, ca, d[i], 0, 0, 0, 1);
}

/** Flange pose in the base frame for joint angles q (rad). */
export function forwardKinematics(q: number[]): Matrix4 {
  const T = new Matrix4();
  for (let i = 0; i < 6; i++) T.multiply(link(i, q[i]));
  return T;
}

/** Pose of every joint frame (the last one is the flange), base frame. */
export function linkFrames(q: number[]): Matrix4[] {
  const T = new Matrix4();
  return q.map((x, i) => T.multiply(link(i, x)).clone());
}

/** Same angle, expressed on the turn closest to `ref` (stays inside the joints' ±360°). */
function nearest(angle: number, ref: number): number {
  const TWO_PI = 2 * Math.PI;
  let v = angle + Math.round((ref - angle) / TWO_PI) * TWO_PI;
  if (v > TWO_PI) v -= TWO_PI;
  if (v < -TWO_PI) v += TWO_PI;
  return v;
}

/**
 * Closed-form inverse kinematics: the solution closest to `near`, or null when the pose is out of reach.
 * @param T flange pose in the base frame (m)
 */
export function solveIK(T: Matrix4, near: number[]): number[] | null {
  const e = T.elements;
  const m = (r: number, c: number) => e[c * 4 + r];
  const px = m(0, 3), py = m(1, 3);
  const wx = px - d[5] * m(0, 2), wy = py - d[5] * m(1, 2);
  const R = Math.hypot(wx, wy);
  if (R < Math.abs(d[3])) return null;
  const phi = Math.atan2(wy, wx), off = Math.acos(d[3] / R);

  let best: number[] | null = null;
  let bestCost = Infinity;
  for (const s1 of [1, -1]) {
    const t1 = phi + s1 * off + Math.PI / 2;
    const sn1 = Math.sin(t1), cs1 = Math.cos(t1);
    const c5 = (px * sn1 - py * cs1 - d[3]) / d[5];
    if (Math.abs(c5) > 1 + 1e-6) continue;
    for (const s5 of [1, -1]) {
      const t5 = s5 * Math.acos(Math.max(-1, Math.min(1, c5)));
      const sn5 = Math.sin(t5);
      const t6 =
        Math.abs(sn5) < 1e-6
          ? near[5] // wrist singularity: any value works, keep the current one
          : Math.atan2((-m(0, 1) * sn1 + m(1, 1) * cs1) / sn5, (m(0, 0) * sn1 - m(1, 0) * cs1) / sn5);
      const T14 = link(0, t1).invert().multiply(T).multiply(link(4, t5).multiply(link(5, t6)).invert());
      const P = new Vector3(0, -d[3], 0).applyMatrix4(T14);
      const L = Math.hypot(P.x, P.y);
      const c3 = (L * L - a[1] * a[1] - a[2] * a[2]) / (2 * a[1] * a[2]);
      if (Math.abs(c3) > 1) continue; // arm too short (or too folded)
      for (const s3 of [1, -1]) {
        const t3 = s3 * Math.acos(c3);
        const t2 = -Math.atan2(P.y, -P.x) + Math.asin(Math.max(-1, Math.min(1, (a[2] * Math.sin(t3)) / L)));
        const T34 = link(1, t2).multiply(link(2, t3)).invert().multiply(T14);
        const t4 = Math.atan2(T34.elements[1], T34.elements[0]);
        const q = [t1, t2, t3, t4, t5, t6].map((v, i) => nearest(v, near[i]));
        const cost = q.reduce((sum, v, i) => sum + (v - near[i]) ** 2, 0);
        if (cost < bestCost) {
          bestCost = cost;
          best = q;
        }
      }
    }
  }
  return best;
}
