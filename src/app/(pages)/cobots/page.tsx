"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { startOfDay } from "date-fns";
import { Bot, Loader2, MoreHorizontal, Plus, Settings2, Trash2 } from "lucide-react";
import api, { errorMessage } from "@/app/services/api";
import { Boundary } from "@/components/feedback/Boundary";
import { WallMessage } from "@/components/feedback/WallMessage";
import { EmptyState, ErrorAlert } from "@/components/feedback/states";
import JobTape from "@/components/kpi/JobTape";
import { useRobots, type RobotRow } from "@/components/shell/RobotsProvider";
import { useRoomSignal, Wall } from "@/components/shell/Room";
import StopRobot from "@/components/shell/StopRobot";
import { InTopBar } from "@/components/shell/TopBar";
import { WallWord } from "@/components/shell/WallWord";
import type { Insets } from "@/components/stage/engine";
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
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/use-auth";
import { useIsDark } from "@/hooks/use-media";
import type { RobotPose } from "@/hooks/useCobotSocket";
import { formatDuration } from "@/lib/kpi";
import { formatVolume } from "@/lib/paint/deposit";
import { isMoving, listed, type Signal } from "@/lib/robot-state";
import type { Waypoint } from "@/lib/trajectory/patterns";
import { cn } from "@/lib/utils";
import type { Kpi } from "./[reference]/types";

const Stage = dynamic(() => import("@/components/stage/Stage"), { ssr: false });
const NO_PATH: Waypoint[] = [];
const INSETS: Insets = { top: 56, right: 16, bottom: 12, left: 16 };
/** Browsers keep only so many 3D pictures alive at a time. */
const MOST_ARMS = 6;

/** Every robot in a room of its own, in the colour of its state: the whole workshop at a glance. */
export default function Robots() {
  const { robots, error, reload } = useRobots();
  const { isAdmin } = useAuth();
  const [pending, setPending] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const remove = async (e: React.MouseEvent) => {
    e.preventDefault(); // stays open until the server has answered
    if (!pending) return;
    setDeleting(true);
    setProblem(null);
    try {
      await api.delete(`/cobots/${encodeURIComponent(pending)}`);
      await reload();
    } catch (err) {
      setProblem(errorMessage(err, "Could not delete the robot. Try again."));
    } finally {
      setDeleting(false);
      setPending(null);
    }
  };

  useEffect(() => {
    document.title = "Robots · Cobot Control";
  }, []);

  const add = isAdmin && (
    <Button asChild>
      <Link href="/cobots/CreateCobot">
        <Plus /> Add a robot
      </Link>
    </Button>
  );
  const alone = robots?.length === 1;

  return (
    <div>
      <h1 className="sr-only">Robots</h1>
      {alone && <WholePage signal={listed(robots[0]).signal} />}
      {!!robots?.length && isAdmin && (
        <InTopBar>
          <Link href="/cobots/CreateCobot" className="ml-auto flex h-10 w-fit items-center gap-2 rounded-[4px] px-3 text-sm font-semibold outline-none hover:bg-room-ink/10 focus-visible:ring-2 focus-visible:ring-room-ink">
            <Plus className="size-[18px]" /> Add a robot
          </Link>
        </InTopBar>
      )}
      {(problem || (error && robots)) && <ErrorAlert message={(problem ?? error)!} onDismiss={problem ? () => setProblem(null) : undefined} className="relative z-10 mx-4 mb-3 w-auto sm:mx-6" />}

      {!robots ? (
        error ? <WallMessage word="No answer" actions={<Button size="lg" onClick={reload}>Try again</Button>}>{error}</WallMessage> : <WallMessage word="Loading" busy />
      ) : robots.length === 0 ? (
        <div className="p-6">
          <EmptyState icon={<Bot />} title="No robots yet" description={isAdmin ? "Add your first robot with a name and its IP address." : "An administrator has to add the robots first."} action={add} />
        </div>
      ) : (
        <ul className={cn("grid gap-1", robots.length === 2 && "lg:grid-cols-2", robots.length === 3 && "lg:grid-cols-3", robots.length > 3 && "md:grid-cols-2 xl:grid-cols-3")}>
          {robots.map((r, i) => (
            <Bay key={r.reference} robot={r} alone={alone} small={robots.length > 3} arm={i < MOST_ARMS} onDelete={isAdmin ? () => setPending(r.reference) : undefined} onStopped={reload} />
          ))}
        </ul>
      )}

      <AlertDialog open={pending !== null} onOpenChange={(o) => !o && !deleting && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {pending}?</AlertDialogTitle>
            <AlertDialogDescription>Its trajectories, its glue tanks and all its recorded jobs are deleted with it. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Keep it</AlertDialogCancel>
            <AlertDialogAction className={buttonVariants({ variant: "destructive" })} onClick={remove} disabled={deleting}>
              {deleting && <Loader2 className="animate-spin" />} Delete robot
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

const HEIGHT = "min-h-[calc(100dvh-4rem-var(--moving,0px))]";

/** With one robot, the top bar belongs to its room too. */
function WholePage({ signal }: { signal: Signal }) {
  useRoomSignal(signal);
  return <Wall signal={signal} from={[50, 62]} className="fixed -z-10" />;
}

function Bay({ robot, alone, small, arm, onDelete, onStopped }: { robot: RobotRow; alone: boolean; small: boolean; arm: boolean; onDelete?: () => void; onStopped: () => void }) {
  const { signal, title } = listed(robot);
  const dark = useIsDark();
  const href = `/cobots/${encodeURIComponent(robot.reference)}`;
  const job = robot.live?.job;

  // The arm as the bridge last reported it, some seconds ago at most
  const q = robot.live?.q;
  const key = JSON.stringify(q?.length === 6 ? q : null);
  const pose = useRef<RobotPose | null>(null);
  useMemo(() => {
    const joints: number[] | null = JSON.parse(key);
    pose.current = joints && { q: joints, tcp: [], robot_mode: 7, safety_mode: 1, runtime_state: 1, t: 0, get receivedAt() { return Date.now(); } };
  }, [key]);

  return (
    <li data-room={signal} className={cn("group relative isolate flex min-h-[34rem] flex-col overflow-hidden text-room-ink", small ? "md:min-h-[38rem]" : alone ? "min-h-[calc(100dvh-4rem)]" : HEIGHT)}>
      {!alone && <Wall signal={signal} from={[50, 55]} className="-z-10" />}
      <div className={cn("pointer-events-none absolute inset-x-5 top-16 h-40 sm:inset-x-7", alone && "sm:h-[34%]")}>
        <WallWord text={title} className="h-full" lines={2} />
      </div>
      <div className="relative z-10 flex items-center gap-3 px-5 pt-3 sm:px-7">
        <h2 className="min-w-0 flex-1 truncate text-2xl font-bold">
          <Link href={href} className="outline-none after:absolute after:inset-0 focus-visible:underline focus-visible:decoration-4 focus-visible:underline-offset-8">
            {robot.reference}
          </Link>
          <span className="sr-only">, {title}</span>
        </h2>
        {onDelete && (
          <DropdownMenu>
            <DropdownMenuTrigger aria-label={`Settings of ${robot.reference}`} className="relative z-10 flex size-10 items-center justify-center rounded-[4px] outline-none hover:bg-room-ink/10 focus-visible:ring-2 focus-visible:ring-room-ink">
              <MoreHorizontal className="size-5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={`${href}/updateIp`}>
                  <Settings2 /> Address and tool
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={onDelete}>
                <Trash2 /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <div className="pointer-events-none relative min-h-64 flex-1">
        {arm && (
          <Boundary>
            <Stage points={NO_PATH} livePoseRef={pose} follow="robot" room={`${signal}-${dark}`} insets={INSETS} ring={job?.count ? Math.max(0, job.point - 1) / job.count : null} className="absolute inset-0" />
          </Boundary>
        )}
      </div>

      <div className="relative flex flex-wrap items-end justify-between gap-4 px-5 pb-4 sm:px-7">
        <p className="min-w-0 flex-1 text-lg font-medium leading-snug">
          {job ? (
            <>
              <b className="block truncate">{job.name ?? "Unnamed job"}</b>
              {job.point ? `Point ${job.point} of ${job.count}` : "Moving to the first point"}
            </>
          ) : signal === "stop" ? (
            "Look at the arm first. Then open this robot here to go on."
          ) : signal === "act" ? (
            "Open this robot to switch its arm on."
          ) : robot.online ? (
            robot.lastJobAt ? `Last job ${when(robot.lastJobAt)}` : "No job yet"
          ) : (
            `Nothing answers at ${robot.ipAddress}`
          )}
        </p>
        {isMoving(robot) && <StopRobot reference={robot.reference} onStopped={onStopped} className="type-wide relative z-10 h-16 px-8 text-xl font-extrabold ring-2 ring-white [&_svg]:size-5" />}
      </div>

      <div className={cn("mx-4 mb-4 rounded-[4px] bg-card p-5 text-card-foreground sm:mx-6 sm:mb-6 sm:p-6", alone && "lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-center lg:gap-10")}>
        <dl className={cn("grid grid-cols-2 gap-x-6 gap-y-4", alone && "sm:grid-cols-4")}>
          <Figure large label="jobs finished today" value={robot.jobsToday.toLocaleString()} />
          <Figure large label="parts painted today" value={robot.partsToday.toLocaleString()} />
          <Figure label="arm at work, 7 days" value={formatDuration(robot.operatingSecondsWeek)} />
          <Figure label={robot.interruptedWeek ? "did not finish, 7 days" : "glue used, 7 days"} value={robot.interruptedWeek ? robot.interruptedWeek.toLocaleString() : formatVolume(robot.glueWeek)} alarm={robot.interruptedWeek > 0} />
        </dl>
        <Today reference={robot.reference} lastJobAt={robot.lastJobAt} className={alone ? "max-lg:mt-5" : "mt-5"} />
      </div>
    </li>
  );
}

const when = (d: string) => new Date(d).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** When the robot worked today. Not a link: the blocks explain themselves under the pointer. */
function Today({ reference, lastJobAt, className }: { reference: string; lastJobAt: string | null; className?: string }) {
  const [jobs, setJobs] = useState<Kpi[] | null>(null);
  const [day, setDay] = useState(() => new Date());
  useEffect(() => {
    let cancelled = false;
    const now = new Date();
    api
      .get<Kpi[]>(`/cobots/${encodeURIComponent(reference)}/kpis`, { params: { from: startOfDay(now).toISOString() } })
      .then(({ data }) => {
        if (cancelled) return;
        setDay(now);
        setJobs(data);
      })
      .catch(() => undefined); // the figures above say enough
    return () => {
      cancelled = true;
    };
  }, [reference, lastJobAt]); // again when a job has ended
  if (!jobs?.length) return null;
  return (
    <div className={cn("relative z-10", className)}>
      <JobTape jobs={jobs} from={day} to={day} compact />
    </div>
  );
}

function Figure({ label, value, large, alarm }: { label: string; value: string; large?: boolean; alarm?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col-reverse justify-end">
      <dt className="text-sm leading-tight text-muted-foreground">{label}</dt>
      <dd className={cn("type-wide font-extrabold leading-tight tabular-nums", large ? "text-4xl" : "whitespace-nowrap text-lg leading-[2.5rem]", alarm && "text-warning-strong")}>{value}</dd>
    </div>
  );
}
