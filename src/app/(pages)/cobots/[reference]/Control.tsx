"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import axios from "axios";
import {
  ChevronRight,
  Clock,
  Droplets,
  Flag,
  Pause,
  Play,
  Plus,
  Power,
  PowerOff,
  RefreshCw,
  Route,
  ShieldAlert,
  ShieldOff,
  Square,
  WifiOff,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ErrorAlert } from "@/components/feedback/states";
import Trajectory3DViewer from "@/components/Trajectory3DViewer";
import { KpiSummary } from "./types";
import { API_CONFIG } from "@/configs";
import { useCobotSocket } from "@/hooks/useCobotSocket";
import { formatVolume } from "@/lib/paint/deposit";
import { prepareStart } from "@/lib/paint/approach";
import { glueNeeded, type PaintJob } from "@/lib/paint/plan";
import type { GlueTank } from "@/hooks/useGlue";

// Types
interface TrajectoryPoint {
  x: number;
  y: number;
  z: number;
  roll: number;
  pitch: number;
  yaw: number;
}

interface Trajectory {
  id: number;
  name: string;
  configuration: TrajectoryPoint[];
  paint?: PaintJob | null;
  cobotReference?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

interface Cobot {
  reference: string;
  ipAddress: string;
  userId?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

interface ControlProps {
  cobotReference: string;
  trajectories: Trajectory[];
  cobot: Cobot | null;
  kpiSummary: KpiSummary | null;
  isGeneratingKpis: boolean;
  status: string;
  setStatus: (status: string) => void;
  startRealTimeUpdates: () => void;
  stopRealTimeUpdates: () => void;
  tanks?: GlueTank[];
  onOpenGlue: () => void;
}

const safeNumber = (val: any) =>
  typeof val === "number" && isFinite(val) ? val : 0;

const Control = ({
  cobotReference,
  trajectories,
  cobot,
  kpiSummary,
  isGeneratingKpis,
  status: externalStatus,
  setStatus,
  startRealTimeUpdates,
  stopRealTimeUpdates,
  tanks,
  onOpenGlue,
}: ControlProps) => {
  const [selectedTask, setSelectedTask] = useState<string | null>(null);
  const [showTaskDropdown, setShowTaskDropdown] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [robotState, setRobotState] = useState<any>(null);
  const [robotStatus, setRobotStatus] = useState<string>("disconnected");
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [connectionError, setConnectionError] = useState<boolean>(false);
  const [reconnecting, setReconnecting] = useState<boolean>(false);
  const [protectiveStop, setProtectiveStop] = useState<boolean>(false);

  // For status time display
  const [trajStartTime, setTrajStartTime] = useState<number | null>(null);
  const [trajEndTime, setTrajEndTime] = useState<number | null>(null);
  const [trajDuration, setTrajDuration] = useState<number | null>(null);
  const [glueUsed, setGlueUsed] = useState<number | null>(null); // litres, measured by the bridge

  // Live duration timer for updating the Duration field
  const [liveDuration, setLiveDuration] = useState<number | null>(null);

  // For produced pieces
  const [producedPieces, setProducedPieces] = useState<number>(
    safeNumber(kpiSummary?.totalProducedPieces)
  );

  // Ref to track if we are running a trajectory
  const runningTrajectoryRef = useRef(false);

  const {
    start,
    stop,
    pause,
    reconnect,
    sendSetpoints,
    socketStatus,
    isConnected: socketConnected,
    powerOn,
    powerOff,
    brakeRelease,
    socket,
    livePoseRef,
  } = useCobotSocket({
    onState: (state) => {
      setRobotState(state);
      if (connectionError) setConnectionError(false);
      if (state?.safety_mode === 3) {
        setProtectiveStop(true);
      } else {
        setProtectiveStop(false);
      }
    },
    onStatus: (statusData) => {
      setRobotStatus(statusData.status);
      setStatus(statusData.status);

      if (statusData.status === "connected") {
        setIsConnected(true);
        setConnectionError(false);
        setReconnecting(false);
      } else if (statusData.status === "disconnected") {
        setIsConnected(false);
      }
    },
    onError: (err) => {
      const errorMessage = err.message || String(err);
      setError(errorMessage);
      if (
        errorMessage.includes("xhr poll error") ||
        errorMessage.includes("Connection error") ||
        errorMessage.includes("connect_error")
      ) {
        setConnectionError(true);
      }
    },
  });

  // Live Duration Timer Effect
  useEffect(() => {
    let interval: NodeJS.Timeout | undefined;
    if (trajStartTime && !trajEndTime && robotStatus === "running") {
      const tick = () =>
        setLiveDuration(Math.floor(Date.now() / 1000 - trajStartTime));
      tick();
      interval = setInterval(tick, 1000);
    }
    // When paused or stopped, keep the last value so the timer freezes
    // instead of falling back to "--:--:--".
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [trajStartTime, trajEndTime, robotStatus]);

  // Listen for trajectory events to update UI and save KPI to backend
  useEffect(() => {
    if (socket) {
      const onTrajectoryStart = (data: { start_time: number }) => {
        setTrajStartTime(data.start_time);
        setTrajEndTime(null);
        setTrajDuration(null);
        setGlueUsed(null);
        runningTrajectoryRef.current = true;
      };
      const onTrajectoryEnd = (data: {
        start_time: number;
        end_time: number;
        duration: number;
        glue_used?: number | null;
      }) => {
        setGlueUsed(data.glue_used ?? null);
        setTrajStartTime(data.start_time);
        setTrajEndTime(data.end_time);
        setTrajDuration(data.duration);
        runningTrajectoryRef.current = false;
        setProducedPieces((prev) => safeNumber(prev) + 1);
        setLiveDuration(null);

        // Save KPI to backend
        /*axios
          .post(
            `${API_CONFIG.API_URL}/cobots/${cobotReference}/kpis`,
            {
              startDate: new Date(data.start_time * 1000),
              endDate: new Date(data.end_time * 1000),
              sprayingTime: data.duration, // duration in seconds
            },
            {
              headers: {
                Authorization: `Bearer ${localStorage.getItem("access_token")}`,
              },
            }
          )
          .catch((err) => {
            console.error("Failed to save KPI:", err);
          });*/
      };
      socket.on("trajectory_start", onTrajectoryStart);
      socket.on("trajectory_end", onTrajectoryEnd);

      // Listen for stop event to save KPI as well
      socket.on(
        "trajectory_stopped",
        (data: { start_time: number; end_time: number; duration: number; glue_used?: number | null }) => {
          setGlueUsed(data.glue_used ?? null);
          setTrajStartTime(data.start_time);
          setTrajEndTime(data.end_time);
          setTrajDuration(data.duration);
          runningTrajectoryRef.current = false;
          setProducedPieces((prev) => safeNumber(prev) + 1);
          setLiveDuration(null);

          // Save KPI to backend
          /*axios
            .post(
              `${API_CONFIG.API_URL}/cobots/${cobotReference}/kpis`,
              {
                startDate: new Date(data.start_time * 1000),
                endDate: new Date(data.end_time * 1000),
                sprayingTime: data.duration, // duration in seconds
              },
              {
                headers: {
                  Authorization: `Bearer ${localStorage.getItem(
                    "access_token"
                  )}`,
                },
              }
            )
            .catch((err) => {
              console.error("Failed to save KPI (stop):", err);
            });*/
        }
      );

      return () => {
        socket.off("trajectory_start", onTrajectoryStart);
        socket.off("trajectory_end", onTrajectoryEnd);
        socket.off("trajectory_stopped");
      };
    }
  }, [socket, cobotReference]);

  // Sync kpiSummary produced pieces on load
  useEffect(() => {
    if (
      typeof kpiSummary?.totalProducedPieces === "number" &&
      !runningTrajectoryRef.current
    ) {
      setProducedPieces(safeNumber(kpiSummary.totalProducedPieces));
    }
  }, [kpiSummary]);

  useEffect(() => {
    if (socketStatus) {
      setRobotStatus(socketStatus);

      if (socketStatus === "connected") {
        setIsConnected(true);
      } else if (socketStatus === "disconnected") {
        setIsConnected(false);
      }
    }
    setIsConnected(socketConnected);
  }, [socketStatus, socketConnected]);

  const handleStart = async () => {
    setError(null);
    if (!selectedTask) {
      setError("Please select a task before starting the robot.");
      return;
    }
    // A paint job starts with the arm in the exact shape it was checked for, wherever the arm is now
    const job = trajectories.find((t) => t.name === selectedTask);
    let approach: { from: number[]; route: number[][] } | null = null;
    if (job?.paint && robotStatus !== "paused") {
      const pose = livePoseRef.current;
      if (!pose || Date.now() - (pose.receivedAt ?? 0) > 2000) {
        setError("The position of the robot is not known. Check that the robot is on and connected, then press Start again.");
        return;
      }
      if (!pose.approach) {
        setError("Restart the robot bridge (rtde_test.py): the running version cannot bring the arm to the start of a paint job safely.");
        return;
      }
      const ready = prepareStart(job.paint.part, job.configuration, pose.q);
      if ("problem" in ready) {
        setError(ready.problem);
        return;
      }
      approach = { from: pose.q, route: ready.route };
    }
    try {
      setTrajStartTime(Date.now() / 1000); // fallback until socket event arrives
      setTrajEndTime(null);
      setTrajDuration(null);

      // Set the setpoints for the selected trajectory before starting!
      const trajectory = trajectories.find((t) => t.name === selectedTask);
      if (trajectory && trajectory.configuration) {
        sendSetpoints(trajectory.configuration, trajectory.paint, approach);
      }

      start();

      await axios.post(
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/start`,
        {},
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );

      if (!isGeneratingKpis) {
        startRealTimeUpdates();
      }
    } catch (err: any) {
      setError(`Failed to start cobot: ${err.message || "Unknown error"}`);
      console.error("Error starting cobot:", err);
    }
  };

  const handleStop = async () => {
    setError(null);
    try {
      const stopTime = Date.now() / 1000;
      let duration = trajStartTime ? stopTime - trajStartTime : 0;

      stop();

      if (trajStartTime && !trajEndTime) {
        setTrajEndTime(stopTime);
        setTrajDuration(duration);
        setLiveDuration(null);
      }

      await axios.post(
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/stop`,
        {},
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );

      if (trajStartTime) {
        setProducedPieces((prev) => safeNumber(prev) + 1);

        // Save KPI on stop
        /*axios
          .post(
            `${API_CONFIG.API_URL}/cobots/${cobotReference}/kpis`,
            {
              startDate: new Date(trajStartTime * 1000),
              endDate: new Date(stopTime * 1000),
              sprayingTime: duration,
            },
            {
              headers: {
                Authorization: `Bearer ${localStorage.getItem("access_token")}`,
              },
            }
          )
          .catch((err) => {
            console.error("Failed to save KPI (stop):", err);
          });*/
      }

      if (isGeneratingKpis) {
        stopRealTimeUpdates();
      }
    } catch (err: any) {
      setError(`Failed to stop cobot: ${err.message || "Unknown error"}`);
      console.error("Error stopping cobot:", err);
    }
  };

  const handlePause = async () => {
    setError(null);
    try {
      pause();

      await axios.post(
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/pause`,
        {},
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
    } catch (err: any) {
      setError(`Failed to pause cobot: ${err.message || "Unknown error"}`);
      console.error("Error pausing cobot:", err);
    }
  };

  const handleSelectTask = (trajectoryId: number, name: string) => {
    setSelectedTask(name);
    setShowTaskDropdown(false);

    // Optionally set setpoints immediately when selecting a trajectory
    const trajectory = trajectories.find((t) => t.id === trajectoryId);
    if (trajectory && trajectory.configuration) {
      sendSetpoints(trajectory.configuration, trajectory.paint);
    } else {
      setError("Selected trajectory has no configuration.");
      return;
    }
  };

  const handleReconnect = () => {
    setReconnecting(true);
    setError(null);
    setTimeout(() => {
      reconnect();
      setTimeout(() => {
        if (!isConnected) {
          setReconnecting(false);
        }
      }, 3000);
    }, 500);
  };

  const handleRecover = () => {
    if (socket) {
      socket.emit("recover_protective_stop");
    }
  };

  const isButtonDisabled = (
    buttonType:
      | "start"
      | "stop"
      | "pause"
      | "power_on"
      | "power_off"
      | "brake_release"
  ): boolean => {
    if (!isConnected) return true;
    switch (buttonType) {
      case "start":
        if (!selectedTask) return true;
        return robotStatus === "running";
      case "stop":
        return robotStatus === "stopped" || robotStatus === "disconnected";
      case "pause":
        return robotStatus !== "running";
      case "power_on":
        return robotStatus === "running" || robotStatus === "paused";
      case "power_off":
        return robotStatus === "stopped" || robotStatus === "disconnected";
      case "brake_release":
        return false;
      default:
        return false;
    }
  };

  // Helper to format seconds to HH:mm:ss
  function formatDuration(seconds: number) {
    if (seconds == null) return "";
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    return [h, m, s].map((n) => n.toString().padStart(2, "0")).join(":");
  }
  function formatDate(ts: number | null) {
    if (!ts) return "";
    const d = new Date(ts * 1000);
    return d.toLocaleString();
  }

  const selectedTrajectory = selectedTask
    ? trajectories.find((t) => t.name === selectedTask)
    : undefined;

  // Glue the selected job needs, against what is left in its tank
  const paint = selectedTrajectory?.paint;
  const needed = selectedTrajectory && paint ? glueNeeded(selectedTrajectory.configuration, paint) : 0;
  const tank = paint ? tanks?.find((t) => t.color === paint.gun.color.toLowerCase()) : undefined;
  const shortOfGlue = !!tank && tank.remaining < needed;
  const glueDeleted = !!paint && !!tanks && !tank;

  const durationText = (() => {
    if (trajDuration !== null) return formatDuration(trajDuration);
    if (trajStartTime) return formatDuration(liveDuration ?? 0);
    return "00:00:00";
  })();

  const statusTone =
    robotStatus === "running"
      ? "bg-success/10 text-success"
      : robotStatus === "paused"
      ? "bg-warning/15 text-warning-foreground"
      : robotStatus === "disconnected"
      ? "bg-muted text-muted-foreground"
      : "bg-destructive/10 text-destructive";
  const statusDot =
    robotStatus === "running"
      ? "bg-success animate-pulse"
      : robotStatus === "paused"
      ? "bg-warning"
      : robotStatus === "disconnected"
      ? "bg-muted-foreground/50"
      : "bg-destructive";

  const createHref = `/cobots/${cobotReference}/trajectories/create`;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {error && !connectionError && (
        <ErrorAlert
          message={error}
          onDismiss={() => setError(null)}
          className="lg:col-span-3"
        />
      )}

      {connectionError && (
        <Alert className="border-warning/50 bg-warning/10 lg:col-span-3 [&>svg]:text-warning-foreground">
          <WifiOff />
          <AlertTitle>Can&apos;t reach the robot server</AlertTitle>
          <AlertDescription>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
              <li>Check the robot server is running at the right address</li>
              <li>Check your network connection is stable</li>
              <li>Check no firewall is blocking the connection</li>
            </ul>
            <Button
              size="sm"
              variant="outline"
              className="mt-3 bg-background"
              onClick={handleReconnect}
              disabled={reconnecting}
            >
              <RefreshCw className={reconnecting ? "animate-spin" : ""} />
              {reconnecting ? "Reconnecting…" : "Try reconnecting"}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {glueDeleted && robotStatus !== "running" && (
        <Alert className="border-warning/50 bg-warning/10 lg:col-span-3 [&>svg]:text-warning-foreground">
          <Droplets />
          <AlertTitle>The glue of this job is not on the Glue page</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>The job can run, but its glue will not be taken off any tank. Create the glue again, or edit the trajectory and choose another one.</span>
            <Button size="sm" variant="outline" className="bg-background" onClick={onOpenGlue}>
              Open Glue
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {tank && shortOfGlue && robotStatus !== "running" && (
        <Alert className="border-warning/50 bg-warning/10 lg:col-span-3 [&>svg]:text-warning-foreground">
          <Droplets />
          <AlertTitle>Not enough {tank.name} for this job</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>
              It needs about {formatVolume(needed)} and{" "}
              {tank.configured ? `the tank has ${formatVolume(tank.remaining)} left.` : "no glue has been recorded for this tank yet."}
            </span>
            <Button size="sm" variant="outline" className="bg-background" onClick={onOpenGlue}>
              Refill glue
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Main: run controls + 3D view */}
      <Card className="flex flex-col overflow-hidden lg:col-span-2">
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:max-w-xs">
            <Select
              value={selectedTrajectory ? String(selectedTrajectory.id) : ""}
              onValueChange={(v) => {
                const t = trajectories.find((tr) => String(tr.id) === v);
                if (t) handleSelectTask(t.id, t.name);
              }}
            >
              <SelectTrigger aria-label="Trajectory to run">
                <span className="flex min-w-0 items-center gap-2">
                  <Route className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">
                    <SelectValue placeholder="Select a trajectory…" />
                  </span>
                </span>
              </SelectTrigger>
              <SelectContent>
                {trajectories.length === 0 ? (
                  <div className="px-2 py-6 text-center text-sm text-muted-foreground">
                    No trajectories yet
                  </div>
                ) : (
                  trajectories.map((traj) => (
                    <SelectItem
                      key={traj.id}
                      value={String(traj.id)}
                      hint={
                        /\bpts?\b/i.test(traj.name)
                          ? undefined
                          : `${traj.configuration?.length ?? 0} pts`
                      }
                    >
                      {traj.name}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="flex gap-2">
            <Button
              onClick={handleStart}
              disabled={isButtonDisabled("start")}
              className="flex-1 bg-success text-success-foreground hover:bg-success/90 sm:flex-none"
            >
              <Play /> Start
            </Button>
            <Button
              variant="outline"
              onClick={handlePause}
              disabled={isButtonDisabled("pause")}
              className="flex-1 sm:flex-none"
            >
              <Pause /> Pause
            </Button>
            <Button
              variant="destructive"
              onClick={handleStop}
              disabled={isButtonDisabled("stop")}
              className="flex-1 sm:flex-none"
            >
              <Square /> Stop
            </Button>
          </div>
        </div>

        <div className="relative flex-1 bg-muted/30 p-4">
          <div className="relative h-80 overflow-hidden rounded-lg border bg-background sm:h-96 md:h-[34rem]">
            <Trajectory3DViewer
              points={selectedTrajectory?.configuration || []}
              livePoseRef={livePoseRef}
              paint={selectedTrajectory?.paint}
            />
            <div className="pointer-events-none absolute left-3 top-12 flex max-w-[60%] flex-wrap gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium capitalize shadow-sm backdrop-blur",
                  statusTone
                )}
              >
                <span className={cn("size-1.5 rounded-full", statusDot)} />
                {robotStatus}
              </span>
              <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-background/80 px-2.5 py-1 text-xs font-medium shadow-sm backdrop-blur">
                <Route className="size-3 shrink-0 text-muted-foreground" />
                <span className="truncate">{selectedTask ?? "No trajectory selected"}</span>
              </span>
            </div>
          </div>
        </div>

        {robotState && (
          <details className="group border-t">
            <summary className="flex cursor-pointer select-none items-center gap-2 px-4 py-3 text-sm font-medium text-muted-foreground hover:text-foreground">
              <ChevronRight className="size-4 transition-transform group-open:rotate-90" />
              Raw robot state
            </summary>
            <pre className="m-0 max-h-72 overflow-auto bg-muted/40 px-4 py-3 font-mono text-xs">
              {JSON.stringify(robotState, null, 2)}
            </pre>
          </details>
        )}
      </Card>

      {/* Sidebar */}
      <div className="space-y-6">
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base">Connection</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Robot server</span>
              <Badge
                variant={
                  isConnected
                    ? "success"
                    : connectionError
                    ? "destructive"
                    : "warning"
                }
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    isConnected
                      ? "bg-success"
                      : connectionError
                      ? "animate-pulse bg-destructive"
                      : "bg-warning"
                  )}
                />
                {isConnected
                  ? "Connected"
                  : connectionError
                  ? "Connection error"
                  : "Disconnected"}
              </Badge>
            </div>
            {cobot && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">IP address</span>
                <span className="font-mono text-sm">{cobot.ipAddress}</span>
              </div>
            )}
            {!isConnected && !reconnecting && (
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={handleReconnect}
              >
                <RefreshCw /> Reconnect
              </Button>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base">Power &amp; brakes</CardTitle>
            <CardDescription>Robot arm power state</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2">
            {protectiveStop && (
              <Alert variant="destructive" className="mb-2">
                <ShieldAlert />
                <AlertTitle>Protective stop</AlertTitle>
                <AlertDescription>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="mt-2"
                    onClick={handleRecover}
                  >
                    <RefreshCw /> Recover
                  </Button>
                </AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                onClick={powerOn}
                disabled={isButtonDisabled("power_on")}
              >
                <Power className="text-success" /> Power on
              </Button>
              <Button
                variant="outline"
                onClick={powerOff}
                disabled={isButtonDisabled("power_off")}
              >
                <PowerOff /> Power off
              </Button>
            </div>
            <Button
              variant="secondary"
              onClick={brakeRelease}
              disabled={isButtonDisabled("brake_release")}
            >
              <ShieldOff /> Release brakes
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base">Current run</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg bg-muted/50 p-4 text-center">
              <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Duration
              </div>
              <div className="mt-1 font-mono text-3xl font-semibold tabular-nums">
                {durationText}
              </div>
            </div>
            <dl className="grid gap-2 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="flex items-center gap-1.5 text-muted-foreground">
                  <Clock className="size-3.5" /> Started
                </dt>
                <dd className="text-right tabular-nums">
                  {trajStartTime ? formatDate(trajStartTime) : "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="flex items-center gap-1.5 text-muted-foreground">
                  <Flag className="size-3.5" /> Ended
                </dt>
                <dd className="text-right tabular-nums">
                  {trajEndTime ? formatDate(trajEndTime) : "—"}
                </dd>
              </div>
              {glueUsed !== null && (
                <div className="flex items-center justify-between gap-4">
                  <dt className="flex items-center gap-1.5 text-muted-foreground">
                    <Droplets className="size-3.5" /> Glue used
                  </dt>
                  <dd className="font-semibold tabular-nums">{formatVolume(glueUsed)}</dd>
                </div>
              )}
              {kpiSummary?.totalSprayingTime && (
                <div className="flex items-center justify-between gap-4 border-t pt-2">
                  <dt className="flex items-center gap-1.5 text-muted-foreground">
                    <Droplets className="size-3.5" /> Total spraying time
                  </dt>
                  <dd className="font-semibold text-primary tabular-nums">
                    {kpiSummary.totalSprayingTime}
                  </dd>
                </div>
              )}
            </dl>
          </CardContent>
        </Card>

        <Button asChild variant="outline" className="w-full">
          <Link href={createHref}>
            <Plus /> Create trajectory
          </Link>
        </Button>
      </div>
    </div>
  );
};

export default Control;
