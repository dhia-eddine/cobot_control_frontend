import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Pause, Play, Square } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRobots } from "@/components/shell/RobotsProvider";
import { DESK, useDesk } from "@/hooks/use-desk";
import type { CobotSocket } from "@/hooks/useCobotSocket";
import { formatDuration } from "@/lib/kpi";
import { formatVolume } from "@/lib/paint/deposit";
import { JobStrip } from "@/components/trajectory/JobStrip";
import { arrivalTimes, secondsLeft } from "@/lib/trajectory/timing";
import { cn } from "@/lib/utils";
import type { Trajectory } from "./types";
import type { Run } from "./useRun";

const KEY = "relative flex h-16 select-none items-center justify-center gap-2 overflow-hidden rounded-[4px] px-2 text-base font-bold sm:px-5 outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-stage-raised disabled:cursor-not-allowed [&_svg]:size-5 [&_svg]:shrink-0";

/** Always at the bottom of the robot's page, on every tab, so that Stop is where the hand expects it. */
export default function ControlBar({ reference, robot, run, trajectories, slim = false }: { reference: string; robot: CobotSocket; run: Run; trajectories: Trajectory[]; /** Small screens: only the keys while nothing runs, to leave room for the page. */ slim?: boolean }) {
  // As long as this bar is there, the menu needs no Stop for this robot
  const { setControlled } = useRobots();
  useEffect(() => {
    setControlled(reference);
    return () => setControlled(null);
  }, [reference, setControlled]);

  const desk = useRef<HTMLElement>(null);
  useDesk(desk);
  const { status, job, stopping } = robot;
  const { selected, shown, glue, blocker } = run;
  const idle = status === "stopped";
  const times = useMemo(() => arrivalTimes(shown?.configuration ?? []), [shown]);
  const total = times[times.length - 1] ?? 0;

  return (
    <section ref={desk} aria-label="Job controls" className={cn(DESK, "bg-stage-raised text-stage-foreground")}>
      <div className="grid gap-3 p-3 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-6">
        <div className={cn("grid min-w-0 gap-x-6 gap-y-2 min-[1240px]:grid-cols-[17rem_minmax(0,1fr)] min-[1240px]:items-center", slim && idle && "max-md:hidden")}>
          <Select value={selected ? String(selected.id) : ""} onValueChange={(v) => run.select(Number(v))} disabled={!idle}>
            <SelectTrigger aria-label="Job to run" className="h-12 rounded-[4px] border-stage-line bg-stage text-base font-bold focus:ring-white disabled:opacity-100 min-[1240px]:h-16">
              <span className="truncate">{job ? job.name ?? "Unnamed job" : <SelectValue placeholder="Choose a job" />}</span>
            </SelectTrigger>
            <SelectContent>
              {trajectories.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted-foreground">No trajectories yet</p>}
              {trajectories.map((t) => (
                <SelectItem key={t.id} value={String(t.id)} hint={`${t.configuration.length} points`}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex min-w-0 items-center gap-5">
            {shown && shown.configuration.length > 1 && (
              <JobStrip
                points={shown.configuration}
                spray={shown.paint?.spray}
                color={shown.paint?.gun.color}
                time={job && job.point > 0 ? times[Math.min(job.point, times.length) - 1] : 0}
                glide={job && status === "running" && job.point > 1 ? times[job.point - 1] - times[job.point - 2] : 0}
                className="h-12 min-w-0 flex-1 max-sm:hidden min-[1240px]:h-14"
              />
            )}
            {job ? (
              <Progress point={job.point} count={job.count} left={shown ? secondsLeft(times, job.point) : null} />
            ) : blocker ? (
              <p id="start-blocker" className={cn("text-stage-muted", shown && "max-w-60 text-sm")}>{blocker}</p>
            ) : selected ? (
              <p className="shrink-0 text-sm text-stage-muted">
                <span className="block text-xl font-bold tabular-nums text-stage-foreground">{formatDuration(total)}</span>
                {glue ? `${formatVolume(glue.needed)} of ${glue.tank?.name ?? "glue"}` : `${selected.configuration.length} points`}
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-[1fr_1fr_1.4fr] gap-2 md:flex">
          <HoldButton onDone={run.begin} disabled={blocker !== null || run.sending} describedBy={blocker ? "start-blocker" : undefined}>
            {run.starting ? <Loader2 className="motion-safe:animate-spin" /> : <Play className="fill-current" />} {run.starting ? "Starting" : status === "paused" ? "Continue" : "Start"}
          </HoldButton>
          <button type="button" onClick={run.pause} disabled={!run.connected || status !== "running" || run.sending} className={cn(KEY, "bg-pause text-warning-foreground hover:bg-pause/85 disabled:bg-white/10 disabled:text-white/50")}>
            <Pause className="fill-current" /> Pause
          </button>
          {/* Never disabled by what the app believes: it also stops a program that was started on the robot itself, and tries without a connection */}
          <button type="button" onClick={run.stop} className={cn(KEY, "type-wide bg-stop text-xl font-extrabold text-white hover:bg-stop/85 md:min-w-44")}>
            {stopping ? <Loader2 className="motion-safe:animate-spin" /> : <Square className="fill-current" />} {stopping ? "Stopping" : "Stop"}
          </button>
        </div>
      </div>
    </section>
  );
}

const HOLD = 700; // ms

/** Starts an arm only when it is meant: a brush of the sleeve over the screen must not. */
function HoldButton({ onDone, disabled, describedBy, children }: { onDone: () => void; disabled: boolean; describedBy?: string; children: React.ReactNode }) {
  const [held, setHeld] = useState(false);
  const [hint, setHint] = useState(false);
  const pressed = useRef(false); // by a finger or a key, as opposed to an assistive tool that only sends a click
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const press = () => {
    if (disabled || held) return;
    pressed.current = true;
    setHeld(true);
    setHint(false);
    timer.current = setTimeout(() => {
      setHeld(false);
      onDone();
    }, HOLD);
  };
  const release = () => {
    clearTimeout(timer.current);
    if (held) setHint(true); // let go too early
    setHeld(false);
  };
  const isKey = (e: React.KeyboardEvent) => e.key === "Enter" || e.key === " ";

  return (
    <button
      type="button"
      disabled={disabled}
      aria-describedby={describedBy}
      title="Hold to start"
      onPointerDown={(e) => e.button === 0 && press()}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onBlur={release}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (!isKey(e)) return;
        e.preventDefault();
        if (!e.repeat) press();
      }}
      onKeyUp={(e) => isKey(e) && release()}
      onClick={() => {
        if (!pressed.current) onDone();
        pressed.current = false;
      }}
      className={cn(KEY, "touch-none flex-col gap-0 bg-run text-white hover:bg-run/85 disabled:bg-white/10 disabled:text-white/50 md:min-w-36")}
    >
      <span aria-hidden className={cn("absolute inset-0 origin-left bg-white/30", held ? "scale-x-100 transition-transform ease-linear" : "scale-x-0")} style={{ transitionDuration: `${HOLD}ms` }} />
      <span className="relative flex items-center gap-2">{children}</span>
      {!disabled && <span className="relative text-xs font-semibold opacity-90">{hint ? "Hold longer" : "Hold to start"}</span>}
    </button>
  );
}

function Progress({ point, count, left }: { point: number; count: number; left: number | null }) {
  const percent = count ? Math.round((Math.max(0, point - 1) / count) * 100) : 0;
  return (
    <p role="progressbar" aria-label="Job progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="w-32 shrink-0 text-sm text-stage-muted">
      <span className="block text-xl font-bold tabular-nums text-stage-foreground">{!point ? "To the start" : left === null ? `${percent}%` : formatDuration(left)}</span>
      {point ? (left === null ? `point ${point} of ${count}` : `left, point ${point} of ${count}`) : "first point next"}
    </p>
  );
}
