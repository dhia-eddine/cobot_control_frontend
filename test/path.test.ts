import { test } from "node:test";
import assert from "node:assert/strict";
import { Matrix4, Vector3 } from "three";
import { analyzeTrajectory, SAFE_LIMITS } from "@/lib/trajectory/safety";
import { DEFAULT_PARAMS, generatePattern, PATTERNS, TOOL_DOWN, toWaypoint } from "@/lib/trajectory/patterns";
import { forwardKinematics, solveIK } from "@/lib/paint/ik";
import { HOME_JOINTS, checkPath, pathIsClear } from "@/lib/paint/clearance";
import { DEFAULT_PART } from "@/lib/paint/parts";
import { autoCover, buildPlan, DEFAULT_GUN } from "@/lib/paint/plan";
import { planApproach, startJoints } from "@/lib/paint/approach";

const point = (x: number, y: number, z: number) => toWaypoint({ x, y, z }, TOOL_DOWN);
const errors = (points: ReturnType<typeof point>[], ...rest: [(number[] | null)?, (number[] | null)?]) =>
  analyzeTrajectory(points, ...rest).issues.filter((i) => i.severity === "error").map((i) => i.message);

test("points the arm must not go to are errors", () => {
  assert.deepEqual(errors([point(-0.6, 0, 0.3), point(-0.6, 0.1, 0.3)]), []);
  assert.match(errors([])[0], /at least one/);
  assert.match(errors([point(-0.6, 0, 0.01)])[0], /table/);
  assert.match(errors([point(-0.6, 0, SAFE_LIMITS.maxZ + 0.1)]).join(), /too high/);
  assert.match(errors([point(-3, 0, 0.3)]).join(), /reach/);
  assert.match(errors([point(-0.05, 0, 0.5)]).join(), /base/);
  assert.match(errors([{ ...point(-0.6, 0, 0.3), x: NaN }]).join(), /invalid/);
});

test("the straight line between two good points is checked too", () => {
  assert.match(errors([point(-0.6, 0.02, 0.3), point(0.6, 0.02, 0.3)]).join(), /passes \d+ mm from the robot base/);
});

test("a path around the robot is refused", () => {
  const ring = Array.from({ length: 40 }, (_, i) => point(0.6 * Math.cos(i / 6), 0.6 * Math.sin(i / 6), 0.3));
  assert.match(errors(ring).join(), /around the robot/);
});

test("a wound-up joint is noticed", () => {
  const quarter = Array.from({ length: 10 }, (_, i) => point(0.6 * Math.cos(i / 6), 0.6 * Math.sin(i / 6), 0.3));
  const tcp = [0.6, 0, 0.3, 0, 3.11, 0.04];
  assert.deepEqual(errors(quarter, tcp, [0, -1, -1, -1, 1, 0]), []);
  assert.match(errors(quarter, tcp, [5.5, -1, -1, -1, 1, 0]).join(), /base \(J1\).*limit/);
});

test("every ready-made pattern is safe with its default settings", () => {
  for (const { kind } of PATTERNS) {
    const points = generatePattern(kind, DEFAULT_PARAMS).map((p) => toWaypoint(p, TOOL_DOWN));
    assert.ok(points.length > 1, kind);
    assert.deepEqual(errors(points), [], kind);
  }
});

test("inverse kinematics gives joints that lead back to the same pose", () => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  for (let n = 0; n < 500; n++) {
    const q = HOME_JOINTS.map((v) => v + random() * 1.2);
    const pose = forwardKinematics(q);
    const back = solveIK(pose, q);
    assert.ok(back, `no solution for ${q}`);
    const [a, b] = [pose.elements, forwardKinematics(back).elements];
    assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 1e-6), `another pose for ${q}`);
  }
  assert.equal(solveIK(new Matrix4().setPosition(new Vector3(3, 0, 0.3)), HOME_JOINTS), null);
});

test("the tip of a tool must stay above the table", () => {
  const low = [point(-0.6, 0, 0.1), point(-0.6, 0.1, 0.1)];
  assert.deepEqual(errors(low), []);
  const issues = analyzeTrajectory(low, null, null, { tool: 0.17 }).issues;
  assert.match(issues[0].message, /tip of the 170 mm tool would be below the table/);
  assert.ok(!pathIsClear(checkPath({ tool: 0.17 }, low)));
  assert.ok(pathIsClear(checkPath({ tool: 0.1 }, low))); // may touch it
});

test("a plain job gets a way to its start around the base, never a straight line through it", () => {
  // The arm stands on one side of the robot, the job begins on the other
  const from = [Math.PI / 2, ...HOME_JOINTS.slice(1)];
  const job = [point(0, -0.6, 0.3), point(0.1, -0.6, 0.3)];
  const route = planApproach({ tool: 0 }, job, from);
  assert.ok(route?.length);
  let q = from;
  for (const next of route) {
    for (let k = 0; k <= 50; k++) {
      const at = new Vector3().setFromMatrixPosition(forwardKinematics(q.map((x, i) => x + ((next[i] - x) * k) / 50)));
      assert.ok(Math.hypot(at.x, at.y) > 0.25 && at.z > 0.05, `${at.toArray()}`);
    }
    q = next;
  }
  assert.ok(new Vector3().setFromMatrixPosition(forwardKinematics(q)).distanceTo(new Vector3(0, -0.6, 0.3)) < 1e-3);
});

test("every ready-made pattern passes the check of the whole arm", () => {
  for (const { kind } of PATTERNS) {
    const points = generatePattern(kind, DEFAULT_PARAMS).map((p) => toWaypoint(p, TOOL_DOWN));
    assert.ok(pathIsClear(checkPath({ tool: 0 }, points)), kind);
  }
});

test("the default paint job is reachable, clear of the part, and has a safe way in", () => {
  const plan = buildPlan(DEFAULT_PART, DEFAULT_GUN, autoCover(DEFAULT_PART, DEFAULT_GUN));
  assert.ok(plan.waypoints.length > 10);
  assert.ok(pathIsClear(checkPath(DEFAULT_PART, plan.waypoints)));
  const steps = planApproach(DEFAULT_PART, plan.waypoints, HOME_JOINTS);
  assert.ok(steps?.length);
  assert.deepEqual(steps.at(-1), startJoints(plan.waypoints));
});
