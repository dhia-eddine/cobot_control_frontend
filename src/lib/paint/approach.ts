import { Matrix4, Quaternion, Vector3 } from "three";
import type { Waypoint } from "../trajectory/patterns";
import { bodyClearance, checkPath, HOME_JOINTS, pathIsClear, type Surroundings } from "./clearance";
import { forwardKinematics, solveIK } from "./ik";
import { waypointQuaternion } from "./plan";

/**
 * Getting to the first point of a job. The robot program only moves in straight lines, and a straight line from wherever
 * the arm was left could go through the base, the table or the part. The arm also keeps the way its elbow and wrist are
 * folded in a straight line, and a job is checked for one way of folding. So before it starts, the arm is brought to
 * exactly that shape by joint moves that were checked.
 */

const ONE = new Vector3(1, 1, 1);
const STEP = 0.04; // rad between checked poses

/** Joint angles at the first waypoint, as assumed by checkPath. Null when it cannot be reached. */
export function startJoints(waypoints: Waypoint[]): number[] | null {
  if (!waypoints.length) return null;
  const from = forwardKinematics(HOME_JOINTS);
  const p0 = new Vector3().setFromMatrixPosition(from), q0 = new Quaternion().setFromRotationMatrix(from);
  const w = waypoints[0], p1 = new Vector3(w.x, w.y, w.z), q1 = waypointQuaternion(w);
  let q: number[] | null = HOME_JOINTS;
  const n = Math.max(20, Math.ceil(p0.distanceTo(p1) / 0.02), Math.ceil(q0.angleTo(q1) / 0.05));
  for (let k = 1; q && k <= n; k++) q = solveIK(new Matrix4().compose(p0.clone().lerp(p1, k / n), q0.clone().slerp(q1, k / n), ONE), q);
  return q;
}

/**
 * Whether the arm can turn all joints together from a to b without touching anything. An arm that is already very
 * close to the part may leave it, but not come closer.
 */
export function jointMoveIsClear(around: Surroundings, a: number[], b: number[]): boolean {
  const n = Math.max(1, Math.ceil(Math.max(...a.map((x, i) => Math.abs(b[i] - x))) / STEP));
  let last = bodyClearance(around, a);
  let leaving = last < 0;
  for (let k = 1; k <= n; k++) {
    const c = bodyClearance(around, a.map((x, i) => x + ((b[i] - x) * k) / n));
    if (c >= 0) leaving = false;
    else if (!leaving || c < last - 1e-4) return false;
    last = c;
  }
  return last >= 0;
}

/** Joint poses to drive through, one after the other, to start the job safely from `from`. Null when there is no safe way. */
export function planApproach(around: Surroundings, waypoints: Waypoint[], from: number[]): number[][] | null {
  const goal = startJoints(waypoints);
  if (!goal) return null;
  if (jointMoveIsClear(around, from, goal)) return [goal];

  // Ways out: back off along the gun, or straight up; then over a raised pose
  const T = forwardKinematics(from);
  const at = new Vector3().setFromMatrixPosition(T), turn = new Quaternion().setFromRotationMatrix(T);
  const back = new Vector3(0, 0, -1).applyQuaternion(turn);
  const outs: (number[] | null)[] = [null];
  for (const d of [0.1, 0.2, 0.3]) for (const dir of [back, new Vector3(0, 0, 1)]) {
    const q = solveIK(new Matrix4().compose(at.clone().addScaledVector(dir, d), turn, ONE), from);
    if (q && q.every((x, i) => Math.abs(x - from[i]) < 1.2)) outs.push(q);
  }
  // Raised: the arm folded up above the base, turned to where the arm is, to the job, or half-way
  const raised = (base: number) => [base, -1.75, -1.75, -1.2, 1.57, HOME_JOINTS[5]];
  const vias = [[HOME_JOINTS], [raised(goal[0])], [raised(from[0]), raised(goal[0])], [raised(from[0]), HOME_JOINTS]];
  for (const out of outs) {
    for (const via of [[], ...vias]) {
      const route = [...(out ? [out] : []), ...via, goal];
      let q = from;
      if (route.every((next) => {
        const ok = jointMoveIsClear(around, q, next);
        q = next;
        return ok;
      })) return route;
    }
  }
  return null;
}

/** What to send to the robot to run a saved job from `from`, or why it must not run. */
export function prepareStart(around: Surroundings, waypoints: Waypoint[], from: number[]): { route: number[][] } | { problem: string } {
  if (!pathIsClear(checkPath(around, waypoints))) {
    return { problem: "This job is not safe to run: the arm would touch something or get stuck on the way. Open the trajectory with Edit, fix it and save it again." };
  }
  const route = planApproach(around, waypoints, from);
  if (!route) {
    return { problem: "The arm cannot get from where it is now to the start of this job without touching something. Move it by hand to an open space above the table, then try again." };
  }
  return { route };
}
