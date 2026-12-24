"use client";
import { useEffect, useMemo, useState } from "react";
import api, { errorStatus } from "@/app/services/api";
import type { CobotSocket } from "@/hooks/useCobotSocket";
import type { GlueTank } from "@/hooks/useGlue";
import { planApproach, prepareStart } from "@/lib/paint/approach";
import { checkPath, PAINT_LIMITS, pathIsClear, type Surroundings } from "@/lib/paint/clearance";
import { glueNeeded } from "@/lib/paint/plan";
import { startBlocker } from "@/lib/robot-state";
import { analyzeTrajectory } from "@/lib/trajectory/safety";
import type { Cobot, Trajectory } from "./types";

/** How often the way from the arm to the first point is looked for again while nothing runs. */
const CHECK_EVERY = 2000;

/** What the arm must keep clear of during this job, and what it carries. */
export const surroundingsOf = (t: Trajectory, cobot: Pick<Cobot, "toolLength">): Surroundings => t.paint?.part ?? { tool: cobot.toolLength ?? 0 };

/** Why this path must not run, or null. The same checks as in the editor; old trajectories may never have had them. */
export function pathProblem(t: Trajectory, cobot: Pick<Cobot, "toolLength">): string | null {
  if (t.damaged) return "Its saved record is damaged. Open it with Edit, check it and save it again.";
  const { issues } = analyzeTrajectory(t.configuration, null, null, t.paint ? PAINT_LIMITS : { tool: cobot.toolLength ?? 0 });
  const error = issues.find((i) => i.severity === "error");
  if (error) return `${error.message}.`;
  return pathIsClear(checkPath(surroundingsOf(t, cobot), t.configuration)) ? null : "The arm would touch something or get stuck on this path.";
}

interface Options {
  robot: CobotSocket;
  cobot: Cobot | null;
  trajectories: Trajectory[];
  tanks?: GlueTank[];
  /** The saved version of a trajectory turned out to be another one than the one on this page. */
  onChanged: (t: Trajectory) => void;
}

/** The chosen job, what stands in its way, and the buttons that act on it. */
export function useRun({ robot, cobot, trajectories, tanks, onChanged }: Options) {
  const { link, status, external, stopFailure, condition, job, expired, setError, livePoseRef, stopsRef, send, start } = robot;
  const connected = link === "connected";
  const [selectedId, select] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [starting, setStarting] = useState(false);
  /** Whether there is a safe way from where the arm is to the first point; null when it is not known where the arm is. */
  const [wayIn, setWayIn] = useState<boolean | null>(null);

  const selected = trajectories.find((t) => t.id === selectedId) ?? null;
  /** What the arm is doing, or would do after Start. Also right for a job that somebody else started. */
  const shown = job ? trajectories.find((t) => t.id === job.trajectoryId) ?? null : selected;
  const problem = useMemo(() => (selected && cobot ? pathProblem(selected, cobot) : null), [selected, cobot]);

  useEffect(() => {
    setWayIn(null);
    if (!selected || !cobot || problem || status !== "stopped") return;
    let checked: string | null = null;
    const check = () => {
      const pose = livePoseRef.current;
      const key = pose && pose.q.map((v) => v.toFixed(2)).join();
      if (key === checked) return; // the arm has not moved
      checked = key;
      setWayIn(pose ? planApproach(surroundingsOf(selected, cobot), selected.configuration, pose.q) !== null : null);
    };
    check();
    const id = setInterval(check, CHECK_EVERY);
    return () => clearInterval(id);
  }, [selected, cobot, problem, status, livePoseRef]);

  const blocker = stopFailure
    ? "The last stop was not confirmed. Look at the arm first."
    : expired
    ? "Your session has ended. You can stop the robot, but not start it."
    : startBlocker(connected, condition, status, !!selected, external) ?? (status === "stopped" && selected ? problem ?? (wayIn === false ? "There is no safe way from here to the first point. Move the arm by hand to an open space above the table." : null) : null);

  // Glue the job needs, against what is left in its tank
  const glue = useMemo(() => {
    if (!selected?.paint) return null;
    const color = selected.paint.gun.color.toLowerCase();
    const tank = tanks?.find((t) => t.color === color);
    const needed = glueNeeded(selected.configuration, selected.paint);
    return { color, needed, tank, deleted: !!tanks && !tank, short: !!tank && tank.remaining < needed };
  }, [selected, tanks]);

  const act = async (action: () => Promise<unknown>) => {
    setSending(true);
    setError(null);
    try {
      await action();
    } finally {
      setSending(false);
    }
  };

  /** The page may be hours old: what runs is what is saved now, and only after somebody saw it. */
  const isCurrent = async (t: Trajectory) => {
    try {
      const { data } = await api.get<Trajectory>(`/cobots/${encodeURIComponent(cobot!.reference)}/trajectories/${t.id}`, { timeout: 1500 }); // the bridge takes no order that is older than 3 s
      if (data.updatedAt === t.updatedAt) return true;
      onChanged(data);
      setError(`${data.name} was changed after this page was opened. This is the new version: look at it, then start.`);
      return false;
    } catch (err) {
      if (errorStatus(err) !== 404) return true; // without the backend, the copy on this page is all there is
      setError(`${t.name} was deleted by somebody else.`);
      return false;
    }
  };

  const begin = () => {
    setStarting(true);
    return act(async () => {
      const seen = livePoseRef.current?.t; // what the user looks at now, not what is there after the checks
      const stops = stopsRef.current;
      if (status === "paused") return send("start", null, seen);
      if (!selected || !cobot || !(await isCurrent(selected)) || stops !== stopsRef.current) return;
      const pose = livePoseRef.current;
      if (!pose || !seen) return setError("The robot is not reachable any more.");
      const ready = prepareStart(surroundingsOf(selected, cobot), selected.configuration, pose.q);
      if ("problem" in ready) return setError(ready.problem);
      return start({ id: selected.id, name: selected.name, points: selected.configuration, paint: selected.paint, approach: { from: pose.q, route: ready.route }, seen });
    }).finally(() => setStarting(false));
  };

  return {
    connected,
    selected,
    shown,
    select,
    problem,
    wayIn,
    glue,
    blocker,
    sending,
    /** Start was pressed, and the arm does not move yet. */
    starting,
    begin,
    pause: () => act(() => send("pause")),
    /** Never waits for another command: the arm has to stop now. */
    stop: () => {
      setError(null);
      setStarting(false);
      return send("stop");
    },
    command: (c: "power_on" | "power_off" | "brake_release" | "recover_protective_stop") => act(() => send(c)),
  };
}

export type Run = ReturnType<typeof useRun>;
