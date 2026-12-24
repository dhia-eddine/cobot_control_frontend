"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { API_CONFIG } from "@/configs";
import { runsByItself, type Condition, type JobStatus } from "@/lib/robot-state";
import { getToken, setJobRunning } from "@/lib/session";
import { stopRobot } from "@/lib/stop-robot";
import { STOP_WARNING } from "@/lib/stopping";
import type { Waypoint } from "@/lib/trajectory/patterns";

/** Live sample from the bridge's "robot_pose" event (UR base frame, meters / radians). */
export type RobotPose = {
  q: number[]; // 6 joint angles
  tcp: number[]; // x, y, z, rx, ry, rz
  robot_mode: number;
  safety_mode: number;
  runtime_state: number;
  t: number; // bridge timestamp (s)
  /** Spray gun during a paint run: on/off and an id that changes with every run. */
  gun?: { on: boolean; run: number };
  receivedAt?: number; // browser time (ms), set on arrival
};

/** The job in progress. Times are browser times (ms). */
export interface RunningJob {
  name: string | null;
  /** Null when it was started by something that does not say. */
  trajectoryId: number | null;
  startedBy: string;
  startedAt: number;
  /** When the clock of the job would have started if there had been no pauses. */
  clockFrom: number;
  /** Point the arm is moving to, from 1; 0 while it is still on its way to the start. */
  point: number;
  count: number;
}

export type Outcome = "completed" | "stopped" | "failed";
export interface FinishedJob {
  name: string | null;
  outcome: Outcome;
  startedAt: number;
  endedAt: number;
  /** Seconds, without the pauses. */
  worked: number;
  /** Litres; null for plain moves. */
  glueUsed: number | null;
  /** False when the job waits on the bridge because the database was not available; null when there was nothing to save. */
  saved: boolean | null;
}

/**
 * connecting = first try, or lost and trying again. refused = the bridge said no, trying again would not help.
 * outdated = an older bridge is running, which does not know who is signed in or which robot is meant.
 */
export type Link = "connecting" | "connected" | "refused" | "outdated";

export interface JobRequest {
  id: number;
  name: string;
  points: Waypoint[];
  /** For the glue measurement of a paint job. */
  paint?: { spray: boolean[]; gun: { flow: number; color: string } } | null;
  /** Joint poses to drive through before the first point, planned from the pose `from`. The bridge refuses a job without. */
  approach: { from: number[]; route: number[][] };
  /** Time of the last pose when Start was pressed. */
  seen: number;
}

/** Orders that may move the arm. The bridge follows them only when they arrive soon after the picture they were based on. */
const MOVES = ["start", "power_on", "brake_release", "recover_protective_stop"];

type Command = "start" | "stop" | "pause" | "power_on" | "power_off" | "brake_release" | "recover_protective_stop" | "set_setpoints";
interface Reply {
  ok: boolean;
  message: string | null;
}
interface BridgeJob {
  name: string | null;
  trajectory_id?: number | null;
  started_by: string;
  start_time: number;
  now: number;
  /** Seconds without the pauses. */
  worked?: number;
  point: number;
  count: number;
}

/** A message that comes this shortly before a change of state is probably about that change. */
const ERROR_SETTLES = 1500;
/** Older than this, the robot counts as not reachable. */
const POSE_TIMEOUT = 1500;
const HELLO_TIMEOUT = 4000;
/** Bridges before this one start a job without checking its path or the way to its first point. */
const BRIDGE_VERSION = 3;
const OUTDATED = "An old version of the robot bridge is running, without the safety checks of this app. Restart it: python examples\\rtde_test.py";
/** Stopping may take the bridge some seconds when the robot answers slowly. */
const REPLY_TIMEOUT = 12_000;

const toRunningJob = (j: BridgeJob): RunningJob => ({
  name: j.name,
  trajectoryId: j.trajectory_id ?? null,
  clockFrom: Date.now() - (j.worked ?? j.now - j.start_time) * 1000,
  startedBy: j.started_by,
  startedAt: Date.now() - (j.now - j.start_time) * 1000, // the clocks of the two computers may differ
  point: j.point,
  count: j.count,
});

/**
 * The connection to one robot through the bridge. `cobotReference` as it is stored, not URL-encoded.
 * @param address where this page says that the robot is; the bridge moves nothing when it talks to another one
 * @param onJobEnd called once for every job that ends, whoever started it
 */
export function useCobotSocket(cobotReference: string, address: string | null, onJobEnd?: (job: FinishedJob) => void) {
  const socketRef = useRef<Socket | null>(null);
  const livePoseRef = useRef<RobotPose | null>(null);
  const onJobEndRef = useRef(onJobEnd);
  const addressRef = useRef(address);
  useEffect(() => {
    onJobEndRef.current = onJobEnd;
    addressRef.current = address;
  });
  /** How often Stop was pressed: whatever was asked for before the last time must not happen any more. */
  const stopsRef = useRef(0);

  const [link, setLink] = useState<Link>("connecting");
  const [linkProblem, setLinkProblem] = useState<string | null>(null);
  const [status, setStatus] = useState<JobStatus>("stopped");
  const [job, setJob] = useState<RunningJob | null>(null);
  const [lastJob, setLastJob] = useState<FinishedJob | null>(null);
  const [condition, setCondition] = useState<Condition | null>(null);
  const [rawState, setRawState] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The session has ended: the bridge still takes Stop from here, but nothing that moves the arm. */
  const [expired, setExpired] = useState(false);
  /** From the press on Stop until the robot confirmed it; "late" when it takes suspiciously long. */
  const [stopping, setStopping] = useState<false | "sent" | "late">(false);
  /** Why the last Stop was not confirmed. Stays until one is, or until somebody says that the arm stands still. */
  const [stopFailure, setStopFailure] = useState<string | null>(null);
  /** A program that was started at the robot itself is running. */
  const [external, setExternal] = useState(false);

  useEffect(() => {
    const socket = io(API_CONFIG.SOCKET_URL, {
      // Asked again at every attempt, so that signing in again is enough to get back in
      auth: (send) => send({ token: getToken(), cobot: cobotReference }),
      reconnectionDelayMax: 4000,
      timeout: 10_000,
      transports: ["websocket", "polling"],
    });
    socketRef.current = socket;
    let hello: ReturnType<typeof setTimeout> | undefined;
    let current: RunningJob | null = null; // the state, readable in the handlers
    const show = (next: RunningJob | null) => {
      current = next;
      setJob(next);
    };
    const lose = () => {
      clearTimeout(hello);
      livePoseRef.current = null;
      setCondition(null);
    };

    socket.on("connect", () => {
      hello = setTimeout(() => {
        setLink("outdated");
        setLinkProblem(OUTDATED);
      }, HELLO_TIMEOUT);
    });
    socket.on("bridge_info", (info: { version?: number; status: JobStatus; job: BridgeJob | null; expired?: boolean }) => {
      clearTimeout(hello);
      const outdated = (info.version ?? 0) < BRIDGE_VERSION;
      setLink(outdated ? "outdated" : "connected");
      setLinkProblem(outdated ? OUTDATED : null);
      setExpired(!!info.expired);
      setStatus(info.status);
      show(info.job && toRunningJob(info.job));
    });
    socket.on("disconnect", () => {
      lose();
      setLink("connecting");
      setLinkProblem("The connection to the robot bridge was lost. Trying again…");
    });
    socket.on("connect_error", (e: Error & { data?: { code?: string } }) => {
      lose();
      // Not active = the bridge itself refused, so it will not be tried again
      if (socket.active) {
        setLink("connecting");
        setLinkProblem(`The robot bridge does not answer at ${API_CONFIG.SOCKET_URL}. Check that it is running.`);
      } else {
        setLink("refused");
        setLinkProblem(e.message);
      }
    });

    // ~20 Hz joint stream for the 3D digital twin. Stored in a ref (not state) so it never re-renders the page;
    // the 3D viewer reads it every frame. Only a change of condition is worth a render.
    socket.on("robot_pose", (data: RobotPose) => {
      livePoseRef.current = { ...data, receivedAt: Date.now() };
      setCondition((c) =>
        c && c.robotMode === data.robot_mode && c.safetyMode === data.safety_mode && c.runtimeState === data.runtime_state
          ? c
          : { robotMode: data.robot_mode, safetyMode: data.safety_mode, runtimeState: data.runtime_state }
      );
    });
    const watch = setInterval(() => {
      const at = livePoseRef.current?.receivedAt;
      if (at && Date.now() - at > POSE_TIMEOUT) {
        livePoseRef.current = null;
        setCondition(null);
      }
    }, 500);

    socket.on("robot_status", (data: { status: JobStatus; worked?: number | null }) => {
      setStatus(data.status);
      if (current && data.worked != null) show({ ...current, clockFrom: Date.now() - data.worked * 1000 });
    });
    socket.on("robot_state", setRawState);
    socket.on("robot_error", (data: { message: string }) => setError(data.message));
    socket.on("trajectory_start", (data: BridgeJob) => {
      setError(null);
      show(toRunningJob(data));
    });
    socket.on("job_progress", (p: { point: number; count: number }) => current && show({ ...current, ...p }));
    const end = (data: { outcome: Outcome; duration: number; glue_used: number | null; kpi_saved: boolean | null }) => {
      const endedAt = Date.now();
      const finished: FinishedJob = {
        name: current?.name ?? null,
        outcome: data.outcome,
        startedAt: current?.startedAt ?? endedAt - data.duration * 1000,
        endedAt,
        worked: data.duration,
        glueUsed: data.glue_used,
        saved: data.kpi_saved,
      };
      show(null);
      setLastJob(finished);
      onJobEndRef.current?.(finished);
    };
    socket.on("trajectory_end", end);
    socket.on("trajectory_stopped", end);

    return () => {
      clearInterval(watch);
      clearTimeout(hello);
      socket.disconnect();
      livePoseRef.current = null;
      setLink("connecting");
      setLinkProblem(null);
      setStatus("stopped");
      setJob(null);
      setLastJob(null);
      setCondition(null);
      setRawState(null);
      setError(null);
      setStopping(false);
      setStopFailure(null);
    };
  }, [cobotReference]);

  // The pose may be a moment older than the end of a job, so not at once
  const byItself = runsByItself(condition, status);
  useEffect(() => {
    if (!byItself) return setExternal(false);
    const id = setTimeout(() => setExternal(true), 600);
    return () => clearTimeout(id);
  }, [byItself]);

  // An answer to an earlier state is no news any more once the robot is in another one. A message that sends somebody to
  // the emergency stop stays until it is closed.
  const errorSince = useRef(0);
  useEffect(() => {
    errorSince.current = Date.now();
  }, [error]);
  const [robotMode, safetyMode] = [condition?.robotMode, condition?.safetyMode];
  useEffect(() => {
    if (robotMode === undefined || Date.now() - errorSince.current < ERROR_SETTLES) return;
    setError((e) => (e && /emergency stop/i.test(e) ? e : null));
  }, [robotMode, safetyMode]);

  // Also while the connection is lost: the arm may well go on, and this page finds it again when it can
  const busy = status !== "stopped";
  useEffect(() => {
    setJobRunning(busy);
    return () => setJobRunning(false);
  }, [busy]);

  /**
   * Sends a command and waits for the bridge to confirm it. A failure is shown through `error`.
   * `seen`: the time of the picture that the user looked at, when that was not this very moment.
   */
  const send = useCallback(async (command: Command, data?: unknown, seen?: number): Promise<boolean> => {
    const socket = socketRef.current;
    let reply: Reply;
    let late: ReturnType<typeof setTimeout> | undefined;
    if (command === "stop") {
      stopsRef.current++;
      setStopping("sent");
      late = setTimeout(() => setStopping("late"), STOP_WARNING);
    }
    if (!socket?.connected) {
      // A stop does not wait for this page to find its connection again: it opens one of its own
      const problem = command === "stop" ? await stopRobot(cobotReference) : "Not connected to the robot bridge.";
      reply = { ok: !problem, message: problem };
    } else {
      try {
        reply = await socket.timeout(REPLY_TIMEOUT).emitWithAck(command, MOVES.includes(command) ? { seen: seen ?? livePoseRef.current?.t ?? 0, address: addressRef.current } : data ?? null);
      } catch {
        reply = { ok: false, message: "The robot bridge did not confirm the command." };
      }
    }
    clearTimeout(late);
    if (command === "stop") {
      setStopping(false);
      setStopFailure(reply.ok ? null : reply.message ?? "The stop failed.");
    } else if (!reply.ok) setError(reply.message ?? "The command failed.");
    return reply.ok;
  }, [cobotReference]);

  const start = useCallback(
    async ({ id, name, points, paint, approach, seen }: JobRequest) => {
      const stops = stopsRef.current;
      const accepted = await send("set_setpoints", {
        trajectory_id: id,
        name,
        setpoints: points.map((p) => [p.x, p.y, p.z, p.roll, p.pitch, p.yaw]),
        paint: paint ? { spray: paint.spray, flow_ml_min: paint.gun.flow, color: paint.gun.color } : null,
        approach,
      });
      return accepted && stops === stopsRef.current && send("start", null, seen);
    },
    [send]
  );

  const reconnect = useCallback(() => {
    setLink("connecting");
    setLinkProblem(null);
    socketRef.current?.disconnect().connect();
  }, []);

  return { link, linkProblem, expired, status, external, stopping, stopFailure, standsStill: () => setStopFailure(null), job, lastJob, condition, rawState, error, setError, livePoseRef, stopsRef, send, start, reconnect };
}

export type CobotSocket = ReturnType<typeof useCobotSocket>;
