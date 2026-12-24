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
export function startBlocker(connected: boolean, c: Condition | null, status: JobStatus, hasTrajectory: boolean): string | null {
  if (!connected) return "Not connected to the robot bridge.";
  if (status === "running") return "A job is running.";
  if (!c) return "The robot is not reachable. Check that it is on and that its IP address is right.";
  const stop = SAFETY_STOPS[c.safetyMode];
  if (stop) return `${stop}: clear it first.`;
  if (status === "paused") return null;
  if (c.robotMode === POWER_OFF) return "The arm is switched off. Press Power on.";
  if (c.robotMode === IDLE) return "The brakes are on. Press Release brakes.";
  if (c.robotMode !== ARM_READY) return `The arm is not ready (${describe(c).label.toLowerCase()}).`;
  return hasTrajectory ? null : "Choose a trajectory.";
}

/** Which of the power buttons make sense now. */
export function powerActions(connected: boolean, c: Condition | null, status: JobStatus) {
  const known = connected && !!c;
  const idle = status === "stopped";
  return {
    powerOn: known && idle && c.robotMode === POWER_OFF,
    releaseBrakes: known && idle && c.robotMode === IDLE,
    powerOff: known && idle && c.robotMode >= 4,
  };
}
