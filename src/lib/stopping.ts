import { useSyncExternalStore } from "react";
import { stopRobot } from "./stop-robot";

/** How a Stop that was pressed outside of the robot's own page is going. "late": no answer yet, so somebody has to walk. */
export interface Stopping {
  phase: "sent" | "late" | "failed" | "done";
  reason: string | null;
}
/** After this long without an answer to Stop, somebody has to walk to the emergency stop. */
export const STOP_WARNING = 2000;
const CONFIRMED_FOR = 8000;

// Kept outside of the components: the menu that holds the button may close while the robot has not answered yet
let all: Record<string, Stopping> = {};
const listeners = new Set<() => void>();
const set = (reference: string, state: Stopping | null) => {
  const rest = { ...all };
  delete rest[reference];
  all = state ? { ...rest, [reference]: state } : rest;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const NONE = {};
export const useStopping = () => useSyncExternalStore(subscribe, () => all, () => NONE as Record<string, Stopping>);

export async function requestStop(reference: string): Promise<boolean> {
  // Once there is an alarm, it stays while Stop is tried again
  const alarmed = all[reference]?.phase === "late" || all[reference]?.phase === "failed";
  set(reference, { phase: alarmed ? "late" : "sent", reason: null });
  const late = setTimeout(() => set(reference, { phase: "late", reason: null }), STOP_WARNING);
  const reason = await stopRobot(reference);
  clearTimeout(late);
  const result: Stopping = { phase: reason ? "failed" : "done", reason };
  set(reference, result);
  // By then it may well move again
  if (!reason) setTimeout(() => all[reference] === result && set(reference, null), CONFIRMED_FOR);
  return !reason;
}

/** Somebody looked, and the arm stands still. */
export const settleStop = (reference: string) => set(reference, null);
