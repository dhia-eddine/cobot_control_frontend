import type { CobotSocket } from "@/hooks/useCobotSocket";
import { banner, isProtectiveStop, type Banner } from "@/lib/robot-state";
import type { Run } from "./useRun";

export interface NextStep extends Banner {
  /** One sentence about it. */
  text: string;
  /** The one thing that can be done about it from here. */
  action?: { label: string; run: () => void };
}

/** The state of the robot in a word, a sentence and, when there is something to do, the one button for it. */
export function nextStep(ipAddress: string, robot: CobotSocket, run: Run, /** Connected for long enough to know that the robot is silent. */ waited = true): NextStep {
  const { condition, status, job } = robot;
  const starting = run.starting && status !== "running";
  const state: Banner = starting ? { signal: "busy", title: "Starting" } : banner(run.connected, condition, status, robot.external);
  const say = (text: string, label?: string, action?: () => void): NextStep => ({ ...state, text, action: label && action ? { label, run: action } : undefined });

  if (starting) return say("Checking the job. The arm moves in a moment.");
  if (robot.linkProblem) return say(robot.linkProblem, "Try now", robot.reconnect);
  if (!run.connected) return { signal: "off", title: "Connecting", text: "One moment…" };
  if (!condition && !waited) return { signal: "off", title: "Connecting", text: `Looking for the robot at ${ipAddress}…` };
  if (!condition) return say(`Nothing answers at ${ipAddress}, so nobody knows where the arm is. Look at the robot itself. Is it on, and is this its address?`);
  if (isProtectiveStop(condition)) return say("The robot stopped itself. Look at the arm first.", "Unlock the robot", () => run.command("recover_protective_stop"));
  if (state.signal === "stop") return say("This has to be cleared at the robot.");
  if (robot.external) return say("Somebody started a program on the robot's own screen. Stop ends it.");
  if (status === "running") return say(job?.point ? "The arm moves. Keep clear of it." : "The arm moves to the first point.");
  if (status === "paused") return say("Continue goes on from here. Stop ends the job.");
  if (condition.robotMode === 3) return say("Make sure nobody is near the arm.", "Power on", () => run.command("power_on"));
  if (condition.robotMode === 5) return say("The arm may move a little when the brakes open.", "Release brakes", () => run.command("brake_release"));
  if (state.signal === "ready") return say(!run.selected ? "Choose a job below, then hold Start." : run.blocker ? `${run.selected.name} cannot start yet.` : `Hold Start, and the arm begins with ${run.selected.name}.`);
  return say(state.signal === "busy" ? "One moment…" : "Do this at the robot's own screen.");
}
