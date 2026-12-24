import { test } from "node:test";
import assert from "node:assert/strict";
import { banner, describe, listed, powerActions, preflight, runsByItself, startBlocker, type Condition } from "@/lib/robot-state";
import { isEmail, isIPv4, passwordProblem } from "@/lib/validation";
import { getSession } from "@/lib/session";

const ready: Condition = { robotMode: 7, safetyMode: 1, runtimeState: 1 };

test("a job starts only on a ready arm", () => {
  assert.equal(startBlocker(true, ready, "stopped", true), null);
  assert.match(startBlocker(false, ready, "stopped", true)!, /Not connected/);
  assert.match(startBlocker(true, null, "stopped", true)!, /not reachable/);
  assert.match(startBlocker(true, ready, "running", true)!, /running/);
  assert.match(startBlocker(true, ready, "stopped", false)!, /Choose a job/);
  assert.match(startBlocker(true, { ...ready, robotMode: 3 }, "stopped", true)!, /Power on/);
  assert.match(startBlocker(true, { ...ready, robotMode: 5 }, "stopped", true)!, /Release brakes/);
  for (const robotMode of [-1, 0, 1, 2, 4, 6, 8, 42]) assert.ok(startBlocker(true, { ...ready, robotMode }, "stopped", true));
});

test("every safety stop blocks a start, a resume too, and is shown first", () => {
  for (const safetyMode of [3, 4, 5, 6, 7, 8, 9]) {
    const c = { ...ready, safetyMode };
    assert.match(startBlocker(true, c, "stopped", true)!, /clear it first/);
    assert.match(startBlocker(true, c, "paused", true)!, /clear it first/);
    assert.equal(describe(c).tone, "danger");
  }
  assert.equal(startBlocker(true, ready, "paused", false), null);
  assert.equal(describe({ ...ready, safetyMode: 2 }).label, "Ready"); // reduced mode is not a stop
});

test("power buttons follow the arm, and never act during a job", () => {
  assert.deepEqual(powerActions(true, { ...ready, robotMode: 3 }, "stopped"), { powerOn: true, releaseBrakes: false, powerOff: false });
  assert.deepEqual(powerActions(true, { ...ready, robotMode: 5 }, "stopped"), { powerOn: false, releaseBrakes: true, powerOff: true });
  assert.equal(powerActions(true, { ...ready, robotMode: 3, safetyMode: 7 }, "stopped").powerOn, false); // emergency stop
  assert.deepEqual(powerActions(true, ready, "running"), { powerOn: false, releaseBrakes: false, powerOff: false });
  assert.deepEqual(powerActions(false, ready, "stopped"), { powerOn: false, releaseBrakes: false, powerOff: false });
});

test("addresses, emails and passwords", () => {
  for (const ip of ["192.168.1.10", "0.0.0.0", " 10.0.0.255 "]) assert.ok(isIPv4(ip), ip);
  for (const ip of ["", "1.2.3", "1.2.3.4.5", "1.2.3.256", "01.2.3.4", "1.2.3.a", "1..2.3"]) assert.ok(!isIPv4(ip), ip);
  assert.ok(isEmail("a@b.co") && !isEmail("a@b") && !isEmail("a b@c.de"));
  assert.equal(passwordProblem("Abcdef1!"), null);
  for (const bad of ["Ab1!", "abcdef1!", "ABCDEF1!", "Abcdefg!", "Abcdefg1", `Aa1!${"x".repeat(50)}`]) assert.ok(passwordProblem(bad), bad);
});

test("an expired or broken token is no session", () => {
  const token = (exp: number) => ["{}", JSON.stringify({ sub: 1, role: "admin", exp }), "x"].map((s) => Buffer.from(s).toString("base64url")).join(".");
  assert.equal(getSession(token(2000), 1_000_000)?.role, "admin");
  assert.equal(getSession(token(1000), 1_000_000), null);
  assert.equal(getSession("nonsense"), null);
  assert.equal(getSession(null), null);
});

test("the band shows a safety stop before anything else", () => {
  for (const status of ["running", "paused", "stopped"] as const) {
    assert.deepEqual(banner(true, { ...ready, safetyMode: 3 }, status), { signal: "stop", title: "Protective stop" });
  }
  assert.equal(banner(true, ready, "running").signal, "run");
  assert.equal(banner(true, ready, "paused").signal, "pause");
  assert.equal(banner(true, ready, "stopped").signal, "ready");
  assert.equal(banner(true, { ...ready, robotMode: 3 }, "stopped").signal, "act");
  assert.equal(banner(true, { ...ready, robotMode: 4 }, "stopped").signal, "busy");
  assert.equal(banner(true, null, "running").signal, "off"); // never green for a robot nobody hears
  assert.equal(banner(false, ready, "running").signal, "off");
  assert.equal(banner(true, ready, "stopped", true).signal, "run"); // moves without a job of this app: was a calm "Ready"
  assert.match(startBlocker(true, ready, "stopped", true, true)!, /started at the robot/);
  assert.ok(runsByItself({ ...ready, runtimeState: 2 }, "stopped") && !runsByItself({ ...ready, runtimeState: 2 }, "running") && !runsByItself(ready, "stopped"));
  const live = { alarm: null, ready: true, job: null };
  assert.equal(listed({ online: false, status: "running", live }).signal, "off");
  assert.equal(listed({ online: true, status: "running", live }).signal, "run");
  assert.equal(listed({ online: true, status: "stopped", live }).signal, "ready");
  assert.equal(listed({ online: true, status: "stopped", live: { ...live, external: true } }).signal, "run");
  assert.equal(listed({ online: true, status: "stopped", live: { ...live, ready: false } }).signal, "act");
  assert.equal(listed({ online: true, status: "stopped", live: { ...live, alarm: "Emergency stop" } }).signal, "stop"); // was a green "Online"
});

test("the checklist asks for one thing at a time, in the right order", () => {
  const states = (...args: Parameters<typeof preflight>) => preflight(...args).map((s) => s.state).join(" ");
  assert.equal(states(false, null, false), "todo later later later later later");
  assert.equal(states(true, null, false), "done todo later later later later");
  assert.equal(states(true, { ...ready, safetyMode: 3 }, true), "done done todo later later done");
  assert.equal(states(true, { ...ready, robotMode: 3 }, true), "done done done todo later done");
  assert.equal(states(true, { ...ready, robotMode: 4 }, true), "done done done busy later done");
  assert.equal(states(true, { ...ready, robotMode: 5 }, true), "done done done done todo done");
  assert.equal(states(true, ready, false), "done done done done done todo");
  assert.equal(states(true, ready, true), "done done done done done done");
});

test("whenever the checklist is complete, a job can start, and the other way round", () => {
  for (let robotMode = -1; robotMode <= 8; robotMode++) for (let safetyMode = 1; safetyMode <= 9; safetyMode++) for (const chosen of [true, false]) {
    const c = { robotMode, safetyMode, runtimeState: 1 };
    const complete = preflight(true, c, chosen).every((s) => s.state === "done");
    assert.equal(complete, startBlocker(true, c, "stopped", chosen) === null, JSON.stringify([c, chosen]));
  }
});
