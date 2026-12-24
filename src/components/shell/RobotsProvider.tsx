"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import api, { errorMessage } from "@/app/services/api";
import { startOfDay } from "date-fns";
import { knownRobots, rememberRobots, type KnownRobot } from "@/lib/known-robots";
import { isMoving, type Activity, type JobStatus } from "@/lib/robot-state";

/** One robot: what it is doing now, and what it made. */
export interface RobotRow {
  reference: string;
  ipAddress: string;
  online: boolean;
  status: JobStatus | null;
  live: Activity | null;
  /** Painted parts, and all jobs that ran to their end. */
  partsToday: number;
  jobsToday: number;
  /** Of the last 7 days. */
  partsWeek: number;
  jobsWeek: number;
  interruptedWeek: number;
  /** Litres. */
  glueWeek: number;
  operatingSecondsWeek: number;
  lastJobAt: string | null;
}

interface Robots {
  /** Null until they are loaded. */
  robots: RobotRow[] | null;
  error: string | null;
  /** Without the backend: the robots that this browser heard of before. Nobody knows how they are, but the bridge may still stop them. */
  remembered: KnownRobot[];
  reload: () => Promise<void>;
  /** The robot whose control bar is on the page, with a Stop of its own. Any other one needs its Stop in the menu. */
  controlled: string | null;
  setControlled: (reference: string | null) => void;
}

const Context = createContext<Robots>({ robots: null, error: null, remembered: [], reload: async () => undefined, controlled: null, setControlled: () => undefined });
export const useRobots = () => useContext(Context);

const EVERY = 5000;

/** Keeps the list of robots fresh for the menu and the overview, on every page. */
export function RobotsProvider({ children }: { children: React.ReactNode }) {
  const [robots, setRobots] = useState<RobotRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [remembered, setRemembered] = useState<KnownRobot[]>([]);
  const [controlled, setControlled] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const { data } = await api.get<RobotRow[]>("/kpis/fleet", { params: { today: startOfDay(new Date()).toISOString() } });
      setRobots(data);
      setError(null);
      rememberRobots(data.map((r) => ({ reference: r.reference, moving: isMoving(r) })));
    } catch (err) {
      setError(errorMessage(err, "Could not load the robots. Trying again…"));
      setRemembered(knownRobots());
    }
  }, []);

  useEffect(() => {
    const tick = () => document.visibilityState === "visible" && reload();
    reload();
    const id = setInterval(tick, EVERY);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [reload]);

  const value = useMemo(
    () => ({ robots, error, remembered: robots ? [] : remembered, reload, controlled, setControlled }),
    [robots, error, remembered, reload, controlled]
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
