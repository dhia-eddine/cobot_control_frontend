"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  Droplets,
  Flag,
  Package,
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
  TriangleAlert,
  User,
  WifiOff,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ErrorAlert } from "@/components/feedback/states";
import { RobotBadge } from "@/components/robot/RobotBadge";
import Trajectory3DViewer from "@/components/Trajectory3DViewer";
import type { CobotSocket, FinishedJob } from "@/hooks/useCobotSocket";
import type { GlueTank } from "@/hooks/useGlue";
import { useAuth } from "@/hooks/use-auth";
import { formatVolume } from "@/lib/paint/deposit";
import { prepareStart } from "@/lib/paint/approach";
import { glueNeeded } from "@/lib/paint/plan";
import { isProtectiveStop, powerActions, startBlocker } from "@/lib/robot-state";
import { analyzeTrajectory } from "@/lib/trajectory/safety";
import type { Cobot, KpiSummary, Trajectory } from "./types";

interface ControlProps {
  cobotReference: string;
  cobot: Cobot;
  robot: CobotSocket;
  trajectories: Trajectory[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  kpiSummary: KpiSummary | null;
  tanks?: GlueTank[];
  onOpenGlue: () => void;
}

const OUTCOMES: Record<FinishedJob["outcome"], { label: string; variant: "success" | "warning" | "destructive" }> = {
  completed: { label: "Completed", variant: "success" },
  stopped: { label: "Stopped", variant: "warning" },
  failed: { label: "Failed", variant: "destructive" },
};

/** 3725 s -> "01:02:05" */
const clock = (seconds: number) =>
  [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), Math.floor(seconds % 60)].map((n) => String(n).padStart(2, "0")).join(":");
const dateTime = (ms: number) => new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" });

/** Seconds since `from`, counting while `running`. */
function useElapsed(from: number | null, running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (from === null || !running) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [from, running]);
  return from === null ? 0 : Math.max(0, (now - from) / 1000);
}

export default function Control({ cobotReference, cobot, robot, trajectories, selectedId, onSelect, kpiSummary, tanks, onOpenGlue }: ControlProps) {
  const { link, linkProblem, status, job, lastJob, condition, rawState, error, setError, livePoseRef, send, start } = robot;
  const connected = link === "connected";
  const [sending, setSending] = useState(false);
  const [doubts, setDoubts] = useState<string[] | null>(null); // problems to confirm before a start

  const selected = trajectories.find((t) => t.id === selectedId);
  const elapsed = useElapsed(job?.startedAt ?? null, status === "running");
  const blocker = startBlocker(connected, condition, status, !!selected);
  const power = powerActions(connected, condition, status);
  const { isAdmin } = useAuth();

  // Glue the selected job needs, against what is left in its tank
  const paint = selected?.paint;
  const needed = useMemo(() => (selected?.paint ? glueNeeded(selected.configuration, selected.paint) : 0), [selected]);
  const tank = paint ? tanks?.find((t) => t.color === paint.gun.color.toLowerCase()) : undefined;
  const shortOfGlue = !!tank && tank.remaining < needed;
  const glueDeleted = !!paint && !!tanks && !tank;

  const run = async (action: () => Promise<unknown>) => {
    setSending(true);
    setError(null);
    try {
      await action();
    } finally {
      setSending(false);
    }
  };

  const handleStart = (confirmed = false) => {
    if (status === "paused") return run(() => send("start"));
    const pose = livePoseRef.current;
    if (!selected || !pose) return;
    let approach: { from: number[]; route: number[][] } | null = null;
    if (selected.paint) {
      // A paint job starts with the arm in the exact shape it was checked for, wherever the arm is now
      const ready = prepareStart(selected.paint.part, selected.configuration, pose.q);
      if ("problem" in ready) return setError(ready.problem);
      approach = { from: pose.q, route: ready.route };
    } else if (!confirmed) {
      // The editor checks this too, but not for old trajectories, and not from where the arm is now
      const problems = analyzeTrajectory(selected.configuration, pose.tcp, pose.q).issues.filter((i) => i.severity === "error");
      if (problems.length) return setDoubts(problems.map((i) => i.message));
    }
    return run(() => start({ name: selected.name, points: selected.configuration, paint: selected.paint, approach }));
  };

  const shown = job ?? lastJob;
  const progress = job && job.count ? Math.round((Math.max(0, job.point - 1) / job.count) * 100) : 0;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} className="lg:col-span-3" />}

      {linkProblem && (
        <Alert className="border-warning/50 bg-warning/10 lg:col-span-3 [&>svg]:text-warning-foreground">
          <WifiOff />
          <AlertTitle>No connection to the robot bridge</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{linkProblem}</span>
            <Button size="sm" variant="outline" className="bg-background" onClick={robot.reconnect}>
              <RefreshCw /> Try now
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {isProtectiveStop(condition) && (
        <Alert variant="destructive" className="lg:col-span-3">
          <ShieldAlert />
          <AlertTitle>Protective stop</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>The robot stopped itself. Look at the arm and remove what it touched or what blocked it, then unlock it.</span>
            <Button size="sm" variant="destructive" disabled={sending} onClick={() => run(() => send("recover_protective_stop"))}>
              <RefreshCw /> Unlock the robot
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {glueDeleted && status === "stopped" && (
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

      {tank && shortOfGlue && status === "stopped" && (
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
      <Card className="flex min-w-0 flex-col overflow-hidden lg:col-span-2">
        {/* Wraps when there is no room: Stop must never be cut off, whatever the window or the trajectory's name */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
          <div className="min-w-0 flex-[1_1_11rem] sm:max-w-xs">
            <Select value={selected ? String(selected.id) : ""} onValueChange={(v) => onSelect(Number(v))} disabled={status !== "stopped"}>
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
                  <div className="px-2 py-6 text-center text-sm text-muted-foreground">No trajectories yet</div>
                ) : (
                  trajectories.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)} hint={/\bpts?\b/i.test(t.name) ? undefined : `${t.configuration?.length ?? 0} pts`}>
                      {t.name}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-auto flex-wrap gap-2 sm:flex-none">
            <Button
              onClick={() => handleStart()}
              disabled={blocker !== null || sending}
              aria-describedby={blocker ? "start-blocker" : undefined}
              className="flex-1 bg-success text-success-foreground hover:bg-success/90 sm:flex-none"
            >
              <Play /> {status === "paused" ? "Continue" : "Start"}
            </Button>
            <Button variant="outline" onClick={() => run(() => send("pause"))} disabled={!connected || status !== "running" || sending} className="flex-1 sm:flex-none">
              <Pause /> Pause
            </Button>
            {/* Never disabled by what the app believes: it also stops a program that was started on the robot itself */}
            <Button variant="destructive" onClick={() => run(() => send("stop"))} disabled={!connected} className="flex-1 sm:flex-none">
              <Square /> Stop
            </Button>
          </div>
        </div>

        {blocker && status === "stopped" && connected && (
          <p id="start-blocker" className="border-b bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
            {blocker}
          </p>
        )}
        {job && (
          <div className="border-b px-4 py-3">
            <div className="mb-1.5 flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span className="truncate">
                {status === "paused" ? "Paused" : job.point === 0 ? "Moving to the start" : `Point ${job.point} of ${job.count}`}
                {job.name && <> · {job.name}</>}
              </span>
              <span className="tabular-nums">{progress}%</span>
            </div>
            <div role="progressbar" aria-label="Job progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className={cn("h-full rounded-full transition-[width] duration-300", status === "paused" ? "bg-warning" : "bg-success")} style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        <div className="relative flex-1 bg-muted/30 p-4">
          <div className="relative h-80 overflow-hidden rounded-lg border bg-background sm:h-96 md:h-[34rem]">
            <Trajectory3DViewer points={selected?.configuration || []} livePoseRef={livePoseRef} paint={selected?.paint} />
            <div className="pointer-events-none absolute left-3 top-12 flex max-w-[60%] flex-wrap gap-2">
              <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-background/80 px-2.5 py-1 text-xs font-medium shadow-sm backdrop-blur">
                <Route className="size-3 shrink-0 text-muted-foreground" />
                <span className="truncate">{selected?.name ?? "No trajectory selected"}</span>
              </span>
            </div>
          </div>
        </div>

        {rawState && (
          <details className="group border-t">
            <summary className="flex cursor-pointer select-none items-center gap-2 px-4 py-3 text-sm font-medium text-muted-foreground hover:text-foreground">
              <ChevronRight className="size-4 transition-transform group-open:rotate-90" />
              Raw robot state
            </summary>
            <pre className="m-0 max-h-72 overflow-auto bg-muted/40 px-4 py-3 font-mono text-xs">{JSON.stringify(rawState, null, 2)}</pre>
          </details>
        )}
      </Card>

      {/* Sidebar */}
      <div className="space-y-6">
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base">Robot</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Row label="Robot bridge">
              <Badge variant={connected ? "success" : link === "connecting" ? "warning" : "destructive"}>
                <span className={cn("size-1.5 rounded-full", connected ? "bg-success" : link === "connecting" ? "animate-pulse bg-warning" : "bg-destructive")} />
                {{ connected: "Connected", connecting: "Connecting…", refused: "Refused", outdated: "Old version" }[link]}
              </Badge>
            </Row>
            <Row label="Arm">
              <RobotBadge connected={connected} condition={condition} />
            </Row>
            <Row label="IP address">
              <span className="font-mono text-sm">{cobot.ipAddress}</span>
            </Row>
            {isAdmin && connected && !condition && (
              <Button asChild variant="outline" size="sm" className="w-full">
                <Link href={`/cobots/${encodeURIComponent(cobotReference)}/updateIp`}>Change the IP address</Link>
              </Button>
            )}
            <div className="grid gap-2 pt-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <Button variant="outline" disabled={!power.powerOn || sending} onClick={() => run(() => send("power_on"))}>
                <Power className="text-success" /> Power on
              </Button>
              <Button variant="outline" disabled={!power.powerOff || sending} onClick={() => run(() => send("power_off"))}>
                <PowerOff /> Power off
              </Button>
              <Button variant="secondary" className="sm:col-span-2 lg:col-span-1 xl:col-span-2" disabled={!power.releaseBrakes || sending} onClick={() => run(() => send("brake_release"))}>
                <ShieldOff /> Release brakes
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-4">
            <CardTitle className="text-base">{job ? "Current run" : "Last run"}</CardTitle>
            {!job && lastJob && <Badge variant={OUTCOMES[lastJob.outcome].variant}>{OUTCOMES[lastJob.outcome].label}</Badge>}
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg bg-muted/50 p-4 text-center">
              <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Duration</div>
              <div className="mt-1 font-mono text-3xl font-semibold tabular-nums">
                {clock(job ? elapsed : lastJob ? (lastJob.endedAt - lastJob.startedAt) / 1000 : 0)}
              </div>
            </div>
            <dl className="grid gap-2 text-sm">
              <Fact icon={<Clock />} label="Started" value={shown ? dateTime(shown.startedAt) : "—"} />
              {job ? (
                <Fact icon={<User />} label="Started by" value={job.startedBy} />
              ) : (
                <Fact icon={<Flag />} label="Ended" value={lastJob ? dateTime(lastJob.endedAt) : "—"} />
              )}
              {!job && lastJob?.glueUsed != null && <Fact icon={<Droplets />} label="Glue used" value={formatVolume(lastJob.glueUsed)} strong />}
              {!job && lastJob?.saved === false && (
                <p className="flex gap-1.5 rounded-md bg-warning/10 p-2 text-xs text-warning-foreground">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                  The database was not available. The bridge keeps this job and adds it to the KPIs later.
                </p>
              )}
            </dl>
          </CardContent>
        </Card>

        {kpiSummary && (
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-base">Since the beginning</CardTitle>
              <CardDescription>
                {kpiSummary.numberOfInterruptedJobs > 0 ? `${kpiSummary.numberOfInterruptedJobs} more stopped or failed` : "Every job ran to its end"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-2 text-sm">
                <Fact icon={<CheckCircle2 />} label="Parts made" value={kpiSummary.numberOfProducedPieces.toLocaleString()} strong />
                <Fact icon={<Clock />} label="Average per part" value={kpiSummary.averageTimePerPiece} />
                <Fact icon={<Droplets />} label="Glue sprayed" value={formatVolume(kpiSummary.totalQuantityGlue)} />
                <Fact icon={<Package />} label="Spraying time" value={kpiSummary.totalSprayingTime} />
              </dl>
            </CardContent>
          </Card>
        )}

        <Button asChild variant="outline" className="w-full">
          <Link href={`/cobots/${cobotReference}/trajectories/create`}>
            <Plus /> Create trajectory
          </Link>
        </Button>
      </div>

      <AlertDialog open={doubts !== null} onOpenChange={(open) => !open && setDoubts(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>This trajectory may not run safely</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>Checked from where the arm is now:</p>
                <ul className="max-h-56 list-disc space-y-1 overflow-auto pl-5">
                  {doubts?.map((d) => <li key={d}>{d}</li>)}
                </ul>
                <p>The robot would probably stop itself on the way. Stay next to the emergency stop if you run it.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              onClick={() => {
                setDoubts(null);
                handleStart(true);
              }}
            >
              Run it anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

function Fact({ icon, label, value, strong }: { icon: React.ReactNode; label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="flex items-center gap-1.5 text-muted-foreground [&_svg]:size-3.5">
        {icon} {label}
      </dt>
      <dd className={cn("text-right tabular-nums", strong && "font-semibold")}>{value}</dd>
    </div>
  );
}
