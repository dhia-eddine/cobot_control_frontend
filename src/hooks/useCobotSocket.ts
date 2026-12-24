"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { API_CONFIG } from "@/configs";
import type { Condition, JobStatus } from "@/lib/robot-state";
import { getToken, setJobRunning } from "@/lib/session";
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
  startedBy: string;
  startedAt: number;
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
  name: string;
  points: Waypoint[];
  /** For the glue measurement of a paint job. */
  paint?: { spray: boolean[]; gun: { flow: number; color: string } } | null;
  /** Joint poses to drive through before the first point, planned from the pose `from`. */
  approach?: { from: number[]; route: number[][] } | null;
}

type Command = "start" | "stop" | "pause" | "power_on" | "power_off" | "brake_release" | "recover_protective_stop" | "set_setpoints";
interface Reply {
  ok: boolean;
  message: string | null;
}
interface BridgeJob {
  name: string | null;
  started_by: string;
  start_time: number;
  now: number;
  point: number;
  count: number;
}

/** Older than this, the robot counts as not reachable. */
const POSE_TIMEOUT = 1500;
const HELLO_TIMEOUT = 4000;
/** Stopping may take the bridge some seconds when the robot answers slowly. */
const REPLY_TIMEOUT = 12_000;

const toRunningJob = (j: BridgeJob): RunningJob => ({
  name: j.name,
  startedBy: j.started_by,
  startedAt: Date.now() - (j.now - j.start_time) * 1000, // the clocks of the two computers may differ
  point: j.point,
  count: j.count,
});

/**
 * The connection to one robot through the bridge. `cobotReference` as it is stored, not URL-encoded.
 * @param onJobEnd called once for every job that ends, whoever started it
 */
export function useCobotSocket(cobotReference: string, onJobEnd?: (job: FinishedJob) => void) {
  const socketRef = useRef<Socket | null>(null);
  const livePoseRef = useRef<RobotPose | null>(null);
  const onJobEndRef = useRef(onJobEnd);
  useEffect(() => {
    onJobEndRef.current = onJobEnd;
  });

  const [link, setLink] = useState<Link>("connecting");
  const [linkProblem, setLinkProblem] = useState<string | null>(null);
  const [status, setStatus] = useState<JobStatus>("stopped");
  const [job, setJob] = useState<RunningJob | null>(null);
  const [lastJob, setLastJob] = useState<FinishedJob | null>(null);
  const [condition, setCondition] = useState<Condition | null>(null);
  const [rawState, setRawState] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);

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
        setLinkProblem("An old version of the robot bridge is running. Restart it: python examples\\rtde_test.py");
      }, HELLO_TIMEOUT);
    });
    socket.on("bridge_info", (info: { status: JobStatus; job: BridgeJob | null }) => {
      clearTimeout(hello);
      setLink("connected");
      setLinkProblem(null);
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

    socket.on("robot_status", (data: { status: JobStatus }) => setStatus(data.status));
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
        startedAt: endedAt - data.duration * 1000,
        endedAt,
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
    };
  }, [cobotReference]);

  const busy = link === "connected" && status !== "stopped";
  useEffect(() => {
    setJobRunning(busy);
    return () => setJobRunning(false);
  }, [busy]);

  /** Sends a command and waits for the bridge to confirm it. A failure is shown through `error`. */
  const send = useCallback(async (command: Command, data?: unknown): Promise<boolean> => {
    const socket = socketRef.current;
    let reply: Reply;
    if (!socket?.connected) {
      reply = { ok: false, message: "Not connected to the robot bridge." };
    } else {
      try {
        reply = await socket.timeout(REPLY_TIMEOUT).emitWithAck(command, data ?? null);
      } catch {
        reply = { ok: false, message: "The robot bridge did not confirm the command." };
      }
    }
    if (!reply.ok) {
      const message = reply.message ?? "The command failed.";
      // The bridge says so itself when the robot does not answer it
      const urgent = command === "stop" && !/emergency stop/i.test(message) ? " Use the emergency stop button of the robot if it is still moving." : "";
      setError(message + urgent);
    }
    return reply.ok;
  }, []);

  const start = useCallback(
    async ({ name, points, paint, approach }: JobRequest) => {
      const accepted = await send("set_setpoints", {
        name,
        setpoints: points.map((p) => [p.x, p.y, p.z, p.roll, p.pitch, p.yaw]),
        paint: paint ? { spray: paint.spray, flow_ml_min: paint.gun.flow, color: paint.gun.color } : null,
        approach: approach ?? null,
      });
      return accepted && send("start");
    },
    [send]
  );

  const reconnect = useCallback(() => {
    setLink("connecting");
    setLinkProblem(null);
    socketRef.current?.disconnect().connect();
  }, []);

  return { link, linkProblem, status, job, lastJob, condition, rawState, error, setError, livePoseRef, send, start, reconnect };
}

export type CobotSocket = ReturnType<typeof useCobotSocket>;
