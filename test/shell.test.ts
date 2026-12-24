import { test } from "node:test";
import assert from "node:assert/strict";
import type { Trajectory } from "@/app/(pages)/cobots/[reference]/types";
import { knownRobots, rememberRobots, robotInPath } from "@/lib/known-robots";
import { pathProblem } from "@/app/(pages)/cobots/[reference]/useRun";
import { readTrajectory } from "@/lib/trajectory/read";

test("finds the robot in an address, so that there is a Stop when its page fails", () => {
  assert.equal(robotInPath("/cobots/UR-10?tab=kpi"), "UR-10");
  assert.equal(robotInPath("/cobots/UR%2010%2FA/trajectories/3/edit"), "UR 10/A");
  for (const path of ["/cobots", "/cobots/CreateCobot", "/help", "/cobots/%E0%A4%A"]) assert.equal(robotInPath(path), null);
});

test("remembers the robots, whatever is in the storage of the browser", () => {
  const store = new Map<string, string>();
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) } });
  assert.deepEqual(knownRobots(), []);
  rememberRobots([{ reference: "A", moving: true }, { reference: "B", moving: false }]);
  assert.deepEqual(knownRobots(), [{ reference: "A", moving: true }, { reference: "B", moving: false }]);
  for (const junk of ["{", "3", "null", '[null,{"reference":5}]']) {
    store.set("robots", junk);
    assert.deepEqual(knownRobots(), []);
  }
});

test("a record that cannot be read never runs, and never reaches the page as it is", () => {
  const point = { x: 0.4, y: -0.4, z: 0.3, roll: 0, pitch: 3.14, yaw: 0 };
  const paint = {
    version: 1,
    part: { kind: "gear", size: 200, x: 0, y: -0.65, z: 0.2, rotation: 180 },
    gun: { standoff: 120, fan: 24, flow: 22, target: 120, color: "#f59e0b" },
    strokes: [[[0, 0], [0.01, 0]]],
    spray: [false, true],
  };
  const t = { id: 1, name: "T", configuration: [point, { ...point, x: 0.41 }], paint, updatedAt: null } as unknown as Trajectory;
  assert.equal(readTrajectory(t), t);
  const bad = (change: object) => readTrajectory({ ...t, ...change } as Trajectory);
  for (const change of [
    { paint: {} },
    { paint: { ...paint, part: { ...paint.part, kind: "teapot" } } },
    { paint: { ...paint, gun: { ...paint.gun, color: 7 } } },
    { paint: { ...paint, strokes: null } },
    { configuration: null },
    { configuration: [point, { x: 1 }] },
  ]) {
    const read = bad(change);
    assert.ok(read.damaged && read.paint === null && Array.isArray(read.configuration), JSON.stringify(change));
    assert.match(pathProblem(read, { toolLength: null })!, /damaged/);
  }
});
