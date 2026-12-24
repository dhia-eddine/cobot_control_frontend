/** What the numbers in the robot's state mean (Universal Robots, RTDE guide), and what they allow. */

export type Tone = "ok" | "busy" | "warning" | "danger" | "off";

/** The part of the live state that decides what can be done with the arm. */
export interface Condition {
  robotMode: number;
  safetyMode: number;
  /** 2 = a program is running on the robot. */
  runtimeState: number;
}

export type JobStatus = "running" | "paused" | "stopped";

const PROGRAM_RUNS = 2;
/** A program runs that this app did not start. Only true for a moment after a job ended, see useCobotSocket. */
export const runsByItself = (c: Condition | null, status: JobStatus) => status === "stopped" && c?.runtimeState === PROGRAM_RUNS;

const POWER_OFF = 3;
const IDLE = 5;
export const ARM_READY = 7;

const ROBOT_MODES: Record<number, [string, Tone]> = {
  [-1]: ["No controller", "danger"],
  0: ["Disconnected", "danger"],
  1: ["Confirm safety on the robot screen", "warning"],
  2: ["Starting up", "busy"],
  [POWER_OFF]: ["Switched off", "off"],
  4: ["Switching on", "busy"],
  [IDLE]: ["Brakes on", "warning"],
  6: ["Freedrive", "warning"],
  [ARM_READY]: ["Ready", "ok"],
  8: ["Updating firmware", "busy"],
};

const SAFETY_STOPS: Record<number, string> = {
  3: "Protective stop",
  4: "Recovery mode",
  5: "Safeguard stop",
  6: "Emergency stop",
  7: "Emergency stop",
  8: "Safety violation",
  9: "Safety fault",
};

export const isProtectiveStop = (c: Condition | null) => c?.safetyMode === 3;

/** One short line about the arm. `null` = the bridge cannot reach the robot. */
export function describe(c: Condition | null): { label: string; tone: Tone } {
  if (!c) return { label: "Not reachable", tone: "off" };
  const stop = SAFETY_STOPS[c.safetyMode];
  if (stop) return { label: stop, tone: "danger" };
  const [label, tone] = ROBOT_MODES[c.robotMode] ?? [`Mode ${c.robotMode}`, "warning"];
  return { label, tone };
}

/** Why a job cannot start now, or null when it can. */
export function startBlocker(connected: boolean, c: Condition | null, status: JobStatus, hasTrajectory: boolean, external = false): string | null {
  if (!connected) return "Not connected to the robot bridge.";
  if (status === "running") return "A job is running.";
  if (!c) return "The robot is not reachable. Check that it is on and that its IP address is right.";
  const stop = SAFETY_STOPS[c.safetyMode];
  if (stop) return `${stop}: clear it first.`;
  if (status === "paused") return null;
  if (external) return "A program that was started at the robot is running. Press Stop to end it first.";
  if (c.robotMode === POWER_OFF) return "The arm is switched off. Press Power on.";
  if (c.robotMode === IDLE) return "The brakes are on. Press Release brakes.";
  if (c.robotMode !== ARM_READY) return `The arm is not ready (${describe(c).label.toLowerCase()}).`;
  return hasTrajectory ? null : "Choose a job first.";
}

/** Which of the power buttons make sense now. */
export function powerActions(connected: boolean, c: Condition | null, status: JobStatus) {
  const known = connected && !!c;
  const idle = status === "stopped";
  return {
    powerOn: known && idle && !SAFETY_STOPS[c.safetyMode] && c.robotMode === POWER_OFF,
    releaseBrakes: known && idle && !SAFETY_STOPS[c.safetyMode] && c.robotMode === IDLE,
    powerOff: known && idle && c.robotMode >= 4,
  };
}

/** What the signal tower of a machine shows. The colours are in globals.css, under "machine state". */
export type Signal =
  | "run" // green: a job is running
  | "ready" // white with a green lamp: can start
  | "pause" // amber
  | "stop" // red: a safety stop
  | "act" // blue: somebody has to do something first
  | "busy" // blue: wait, the machine is doing it
  | "off"; // hatched: nothing is known about it

export interface Banner {
  signal: Signal;
  title: string;
}

/** The state of one robot in one or two words, for the band over its page. */
export function banner(connected: boolean, c: Condition | null, status: JobStatus, external = false): Banner {
  if (!connected) return { signal: "off", title: "No connection" };
  if (!c) return { signal: "off", title: "Not reachable" };
  const { label, tone } = describe(c);
  if (tone === "danger") return { signal: "stop", title: label };
  if (status === "running") return { signal: "run", title: "Running" };
  if (status === "paused") return { signal: "pause", title: "Paused" };
  if (external) return { signal: "run", title: "Running at the robot" };
  if (c.robotMode === ARM_READY) return { signal: "ready", title: "Ready" };
  return { signal: tone === "busy" ? "busy" : "act", title: label };
}

/** What the bridge last told the backend about a robot. */
export interface Activity {
  alarm: string | null;
  /** Switched on, brakes released. */
  ready: boolean;
  /** A program runs that was started at the robot itself. */
  external?: boolean;
  /** Joint angles (rad); missing from older bridges. */
  q?: number[] | null;
  job: { name: string | null; point: number; count: number } | null;
}

/** The same for a robot in the list, of which only that last report is known. */
export function listed({ online, status, live }: { online: boolean; status: JobStatus | null; live: Activity | null }): Banner {
  if (!online) return { signal: "off", title: "Offline" };
  if (live?.alarm) return { signal: "stop", title: live.alarm };
  if (status === "running") return { signal: "run", title: "Running" };
  if (status === "paused") return { signal: "pause", title: "Paused" };
  if (live?.external) return { signal: "run", title: "Running at the robot" };
  return live && !live.ready ? { signal: "act", title: "Not switched on" } : { signal: "ready", title: "Ready" };
}

/** Whether there is something to stop. */
export const isMoving = (r: Parameters<typeof listed>[0]) => ["run", "pause"].includes(listed(r).signal);

export type StepId = "bridge" | "robot" | "safety" | "power" | "brakes" | "trajectory";
export interface Step {
  id: StepId;
  /** todo = this is what to do now; later = comes after it, so nothing is known about it yet. */
  state: "done" | "todo" | "busy" | "later";
}

/** What must be true before a job can start, in the order in which it has to be done. */
export function preflight(connected: boolean, c: Condition | null, hasTrajectory: boolean): Step[] {
  const mode = c?.robotMode ?? -1;
  const checks: [StepId, boolean, boolean?][] = [
    ["bridge", connected],
    ["robot", !!c && mode > 0],
    ["safety", !!c && !SAFETY_STOPS[c.safetyMode]],
    ["power", mode >= IDLE, mode === 4 || mode === 2 || mode === 8],
    ["brakes", mode === ARM_READY],
  ];
  const next = checks.findIndex(([, ok]) => !ok);
  const steps = checks.map(([id, ok, busy], i): Step => ({ id, state: next < 0 || i < next ? "done" : i > next ? "later" : ok ? "done" : busy ? "busy" : "todo" }));
  // Can be chosen at any time
  return [...steps, { id: "trajectory", state: hasTrajectory ? "done" : next < 0 ? "todo" : "later" }];
}
