import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { nextStep } from "@/app/(pages)/cobots/[reference]/next-step";
import type { Run } from "@/app/(pages)/cobots/[reference]/useRun";
import { createPaintScene } from "@/components/robot/paintScene";
import { createUR10eModel } from "@/components/robot/ur10eModel";
import { createMotion, createPlayer } from "@/components/stage/motion";
import type { CobotSocket } from "@/hooks/useCobotSocket";
import { inkOn, SUGGESTED_COLORS } from "@/lib/paint/colors";
import { forwardKinematics } from "@/lib/paint/ik";
import { DEFAULT_PART } from "@/lib/paint/parts";
import { autoCover, buildPlan, DEFAULT_GUN } from "@/lib/paint/plan";
import { DEFAULT_PARAMS, generatePattern, toWaypoint, TOOL_DOWN } from "@/lib/trajectory/patterns";
import { pathSeconds } from "@/lib/trajectory/timing";

const circle = generatePattern("circle", DEFAULT_PARAMS).map((p) => toWaypoint(p, TOOL_DOWN));

test("the simulated arm is where the path is, at the speed of the robot program", () => {
  const motion = createMotion(circle)!;
  assert.equal(motion.duration, pathSeconds(circle));
  const at = (t: number) => new Vector3().setFromMatrixPosition(forwardKinematics(motion.at(t)));
  assert.ok(at(0).distanceTo(new Vector3(circle[0].x, circle[0].y, circle[0].z)) < 1e-6);
  const last = circle[circle.length - 1];
  assert.ok(at(motion.duration).distanceTo(new Vector3(last.x, last.y, last.z)) < 1e-6);
  // 80 mm/s, and never a jump
  for (let t = 0.1; t <= motion.duration; t += 0.1) assert.ok(at(t).distanceTo(at(t - 0.1)) <= 0.0081);
});

test("a path the arm cannot follow is not played", () => {
  const far = circle.map((p) => ({ ...p, x: p.x + 5 }));
  assert.equal(createMotion(far), null);
  const player = createPlayer();
  player.set(far);
  player.play();
  assert.equal(player.state, "idle");
  assert.equal(player.update(0.1, [0, 0, 0, 0, 0, 0]), null);
});

test("the player goes to the start, plays, and says which point is next", () => {
  const player = createPlayer();
  player.set(circle);
  player.play();
  assert.equal(player.state, "approach");
  assert.equal(player.point, 0);
  let q = player.update(0.01, [0, 0, 0, 0, 0, 0])!.q; // on its way
  player.update(0.01, q);
  assert.equal(player.state, "playing");
  q = player.update(player.duration / 2, q)!.q;
  assert.ok(player.point > 6 && player.point < 12);
  player.update(player.duration, q);
  assert.equal(player.state, "done");
  player.seek(0);
  assert.equal(player.state, "paused");
  assert.equal(player.point, 2);
});

test("jumping to a moment of a paint job shows the glue that is on the part by then", () => {
  const strokes = autoCover(DEFAULT_PART, DEFAULT_GUN);
  const plan = buildPlan(DEFAULT_PART, DEFAULT_GUN, strokes);
  const scene = () => {
    const s = createPaintScene(createUR10eModel());
    s.setJob({ part: DEFAULT_PART, gun: DEFAULT_GUN, strokes }, plan);
    return s;
  };
  const whole = scene();
  whole.seek(1e9);
  const all = whole.hud()!;
  assert.equal(all.state, "done");
  assert.ok(all.coverage > 0.9);
  const half = scene();
  half.seek(half.duration / 2);
  const middle = half.hud()!;
  assert.ok(middle.usedMl > 0.2 * all.usedMl && middle.usedMl < 0.8 * all.usedMl);
  // Forth and back again is the same as going there at once
  half.seek(1e9);
  half.seek(half.duration / 2);
  assert.ok(Math.abs(half.hud()!.usedMl - middle.usedMl) < 1e-6);
});

test("writing on a tank can be read on every glue", () => {
  assert.equal(inkOn("#ffffff"), "#0b1214");
  assert.equal(inkOn("#18181b"), "#ffffff");
  for (const { color } of SUGGESTED_COLORS) assert.match(inkOn(color), /^#(ffffff|0b1214)$/);
});

test("the wall says what the robot does, and never that it is lost while the page is still connecting", () => {
  const robot = (change: object) => ({ linkProblem: null, condition: { robotMode: 7, safetyMode: 1, runtimeState: 1 }, status: "stopped", external: false, job: null, reconnect: () => undefined, ...change }) as unknown as CobotSocket;
  const run = (change: object = {}) => ({ connected: true, starting: false, selected: null, blocker: null, command: async () => undefined, ...change }) as unknown as Run;
  const say = (r: object, u?: object, waited?: boolean) => nextStep("10.0.0.5", robot(r), run(u), waited);
  assert.equal(say({}).signal, "ready");
  assert.equal(say({ status: "running" }).signal, "run");
  assert.equal(say({ status: "paused" }).signal, "pause");
  assert.equal(say({ condition: null }, {}, false).title, "Connecting");
  assert.equal(say({ condition: null }).title, "Not reachable");
  assert.match(say({ condition: null }).text, /Look at the robot itself/);
  assert.equal(say({}, { connected: false }).title, "Connecting");
  assert.equal(say({ linkProblem: "The bridge does not answer." }, { connected: false }).title, "No connection");
  // A fault wins over a job, whatever the page was doing
  const fault = say({ condition: { robotMode: 7, safetyMode: 3, runtimeState: 1 }, status: "running" });
  assert.deepEqual([fault.signal, fault.title, fault.action?.label], ["stop", "Protective stop", "Unlock the robot"]);
  assert.equal(say({ condition: { robotMode: 7, safetyMode: 6, runtimeState: 1 } }).action, undefined);
  assert.equal(say({ condition: { robotMode: 3, safetyMode: 1, runtimeState: 1 } }).action?.label, "Power on");
});
