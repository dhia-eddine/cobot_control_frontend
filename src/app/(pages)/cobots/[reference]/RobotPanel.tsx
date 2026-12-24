"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, ChevronRight, Loader2, Minus, Plus, TriangleAlert, X } from "lucide-react";
import { useRobots } from "@/components/shell/RobotsProvider";
import type { StageHud } from "@/components/stage/Stage";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import type { CobotSocket, FinishedJob, RobotPose, RunningJob } from "@/hooks/useCobotSocket";
import { formatDuration, jobSeconds, outcomeOf, OUTCOMES } from "@/lib/kpi";
import { formatVolume } from "@/lib/paint/deposit";
import { faceLabel } from "@/lib/paint/parts";
import { banner, isProtectiveStop, powerActions, preflight, type Step, type StepId } from "@/lib/robot-state";
import { cn } from "@/lib/utils";
import type { Cobot, Kpi } from "./types";
import type { Run } from "./useRun";

interface Props {
  cobot: Cobot;
  robot: CobotSocket;
  run: Run;
  hud: StageHud | null;
  lastSaved: Kpi | null;
  onOpenGlue: () => void;
}

/** A sheet of paper beside the arm: what is left to do before a job can start, or how it is going. */
export default function RobotPanel({ cobot, robot, run, hud, lastSaved, onOpenGlue }: Props) {
  const { job, condition } = robot;
  const fault = banner(run.connected, condition, robot.status, robot.external).signal === "stop";
  // What just happened here, or what the database knows after the page was opened again
  const last = robot.lastJob ?? (lastSaved && fromKpi(lastSaved));
  return (
    <aside aria-label="Robot details" className="divide-y bg-card text-card-foreground lg:absolute lg:bottom-6 lg:right-6 lg:top-1 lg:h-fit lg:max-h-[calc(100%-1.75rem)] lg:w-[21.5rem] lg:overflow-y-auto lg:rounded-[4px]">
      {fault ? <Recovery robot={robot} /> : job ? <CurrentJob job={job} run={run} /> : <Preflight cobot={cobot} robot={robot} run={run} onOpenGlue={onOpenGlue} />}
      {job && run.shown?.paint && hud?.paint && <Painted hud={hud} run={run} />}
      {!job && last && <LastJob job={last} />}
      <Made reference={cobot.reference} />
      {condition && <Arm pose={robot.livePoseRef} />}
      <Section>
        <Button variant="outline" className="w-full" disabled={!powerActions(run.connected, condition, robot.status).powerOff || run.sending} onClick={() => run.command("power_off")}>
          Switch the arm off
        </Button>
        {robot.rawState && (
          <details className="group mt-3">
            <summary className="flex cursor-pointer select-none items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
              <ChevronRight className="size-4 transition-transform group-open:rotate-90" /> Raw robot state
            </summary>
            <pre className="mt-2 max-h-72 overflow-auto rounded-md bg-muted p-3 font-mono text-xs">{JSON.stringify(robot.rawState, null, 2)}</pre>
          </details>
        )}
      </Section>
    </aside>
  );
}

const fromKpi = (k: Kpi): FinishedJob => ({
  name: k.trajectoryName ?? null,
  outcome: outcomeOf(k),
  startedAt: new Date(k.startDate).getTime(),
  endedAt: new Date(k.endDate).getTime(),
  worked: jobSeconds(k),
  glueUsed: k.quantityGlueUsed,
  saved: true,
});

function Section({ title, aside, children }: { title?: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="p-5">
      {title && (
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-base font-bold">{title}</h2>
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

const STEPS: Record<StepId, { done: string; todo: string }> = {
  bridge: { done: "Bridge connected", todo: "Start the robot bridge" },
  robot: { done: "Robot reachable", todo: "Reach the robot" },
  safety: { done: "No safety stop", todo: "Clear the safety stop" },
  power: { done: "Arm switched on", todo: "Switch the arm on" },
  brakes: { done: "Brakes released", todo: "Release the brakes" },
  trajectory: { done: "Job chosen", todo: "Choose a job" },
};

type Mark = Step["state"] | "warning" | "problem";

function Preflight({ cobot, robot, run, onOpenGlue }: { cobot: Cobot; robot: CobotSocket; run: Run; onOpenGlue: () => void }) {
  const { isAdmin } = useAuth();
  const [all, setAll] = useState(false);
  const { selected, problem, wayIn, glue } = run;
  const steps = preflight(run.connected, robot.condition, !!selected);
  const left = steps.filter((s) => s.state !== "done").length;
  const base = `/cobots/${encodeURIComponent(cobot.reference)}`;
  const link = "font-semibold text-brand underline underline-offset-4";

  const rows: { id: string; state: Mark; label: string; more?: React.ReactNode }[] = steps.map((s) => ({
    id: s.id,
    state: s.state,
    label: s.state === "done" ? STEPS[s.id].done : STEPS[s.id].todo,
    more: s.id === "robot" && s.state === "todo" && (
      <>
        Nothing answers at {cobot.ipAddress}. {isAdmin && <Link href={`${base}/updateIp`} className={link}>Change the address</Link>}
      </>
    ),
  }));
  if (selected) {
    rows.push({
      id: "path",
      state: problem ? "problem" : "done",
      label: problem ? "This path cannot run" : "Path is clear of arm, table and base",
      more: problem && (
        <>
          {problem} <Link href={`${base}/trajectories/${selected.id}/edit`} className={link}>Edit it</Link>
        </>
      ),
    });
    if (!problem && wayIn !== null) {
      rows.push({ id: "way", state: wayIn ? "done" : "problem", label: wayIn ? "Safe way to the first point" : "No safe way to the first point", more: !wayIn && "Move the arm by hand to an open space above the table." });
    }
    if (!selected.paint && cobot.toolLength === null) {
      rows.push({
        id: "tool",
        state: "warning",
        label: "Is a tool mounted?",
        more: (
          <>
            The path was checked for a bare flange. {isAdmin ? <Link href={`${base}/updateIp`} className={link}>Set the length of the tool</Link> : "An administrator can set the length of the tool."}
          </>
        ),
      });
    }
    if (glue) {
      const attention = glue.deleted || glue.short;
      rows.push({
        id: "glue",
        state: attention ? "warning" : "done",
        label: glue.deleted ? "Its glue was deleted" : glue.short ? `Not enough ${glue.tank!.name}` : `Enough ${glue.tank?.name ?? "glue"}`,
        more: attention && (
          <>
            {glue.deleted ? "The job can run, but its glue will not be taken off a tank." : `Needs ${formatVolume(glue.needed)}, ${formatVolume(glue.tank!.remaining)} in the tank.`}{" "}
            <button type="button" onClick={onOpenGlue} className={link}>{glue.deleted ? "Open Glue" : "Refill"}</button>
          </>
        ),
      });
    }
  }
  // What is in order needs no attention: it folds into one line
  const open = rows.filter((r) => r.state !== "done");
  const done = rows.length - open.length;

  return (
    <Section title={left ? "Before you start" : run.blocker ? "Cannot start yet" : open.length ? "Almost ready" : "Ready to start"}>
      {open.length > 0 && <ol className="mb-3 space-y-1">{open.map((r) => <Row key={r.id} {...r} />)}</ol>}
      {done > 0 && (
        <>
          <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="flex w-full items-center gap-3 rounded-[3px] py-1 text-left text-sm font-semibold outline-none hover:text-brand focus-visible:ring-2 focus-visible:ring-ring">
            <span className="flex size-6 items-center justify-center rounded-full bg-success text-success-foreground"><Check className="size-3.5 stroke-[3]" /></span>
            {done} {done === 1 ? "check" : "checks"} passed
            <ChevronDown className={cn("ml-auto size-4 transition-transform", all && "rotate-180")} />
          </button>
          {all && <ul className="mt-1 space-y-1">{rows.filter((r) => r.state === "done").map((r) => <Row key={r.id} {...r} />)}</ul>}
        </>
      )}
      {!selected && (
        <Button asChild variant="outline" size="sm" className="mt-4 w-full">
          <Link href={`${base}/trajectories/create`}>
            <Plus /> New trajectory
          </Link>
        </Button>
      )}
    </Section>
  );
}

const MARKS: Record<Mark, { icon: React.ReactNode; look: string; says: string }> = {
  done: { icon: <Check />, look: "text-success", says: "done" },
  todo: { icon: <ChevronRight />, look: "bg-act text-white", says: "to do now" },
  busy: { icon: <Loader2 className="motion-safe:animate-spin" />, look: "bg-act text-white", says: "in progress" },
  later: { icon: <Minus />, look: "bg-muted text-muted-foreground", says: "not checked yet" },
  warning: { icon: <TriangleAlert />, look: "bg-warning text-warning-foreground", says: "attention" },
  problem: { icon: <X />, look: "bg-stop text-white", says: "problem" },
};

function Row({ state, label, more }: { state: Mark; label: string; more?: React.ReactNode }) {
  const { icon, look, says } = MARKS[state];
  return (
    <li className="flex gap-3 py-1">
      <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full [&_svg]:size-3.5 [&_svg]:stroke-[3]", look)}>{icon}</span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className={cn("text-sm leading-5", state === "later" ? "text-muted-foreground" : state !== "done" && "font-bold")}>
          {label}
          <span className="sr-only">, {says}</span>
        </p>
        {more && <div className="mt-0.5 break-words text-sm leading-5 text-muted-foreground">{more}</div>}
      </div>
    </li>
  );
}

const RECOVERY = {
  protective: [
    "Look at the arm. What did it touch, or what blocked it?",
    "Take away what is in its way, if you can do that safely.",
    "Press Unlock the robot, on the left. The robot refuses for the first 5 seconds.",
    "Does the arm still touch something? Move it to an open space from the robot's own screen, or by hand with Freedrive.",
    "Start the job again. It begins at its first point.",
  ],
  other: [
    "Make sure that nobody is in danger.",
    "Release the emergency stop button by turning it, or clear what the robot's own screen says.",
    "Then this page asks for Power on and Release brakes.",
    "Start the job again. It begins at its first point.",
  ],
};

function Recovery({ robot }: { robot: CobotSocket }) {
  return (
    <Section title="What to do">
      <ol className="space-y-4">
        {RECOVERY[isProtectiveStop(robot.condition) ? "protective" : "other"].map((text, i) => (
          <li key={text} className="flex gap-3">
            <span className="type-wide w-7 shrink-0 text-3xl font-extrabold leading-6">{i + 1}</span>
            <p className="leading-snug">{text}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function CurrentJob({ job, run }: { job: RunningJob; run: Run }) {
  return (
    <Section title="This job">
      <p className="type-wide text-5xl font-extrabold leading-none tabular-nums">
        {job.point || "–"}
        <span className="text-xl font-bold text-muted-foreground"> of {job.count}</span>
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{job.point ? "point the arm is moving to" : "on its way to the first point"}</p>
      <dl className="mt-4 space-y-2">
        <Line label="Started by" value={job.startedBy} />
        <Line label="Started at" value={time(job.startedAt)} />
        {run.shown?.paint && <Line label="Paints a" value={`${run.shown.paint.part.size} mm ${run.shown.paint.part.kind}`} />}
      </dl>
      <p className="mt-4 text-sm text-muted-foreground">The job goes on when you leave this page. Every page has a Stop for it.</p>
    </Section>
  );
}

function Painted({ hud, run }: { hud: StageHud; run: Run }) {
  const paint = hud.paint!, { gun, part } = run.shown!.paint!;
  const old = hud.paint && paint.usedMl === 0; // nothing yet, or a bridge that does not report the gun
  return (
    <Section title="Glue on the part" aside={<span className="flex items-center gap-2 text-sm font-semibold"><span className={cn("size-3 rounded-full ring-1 ring-inset ring-foreground/30", hud.spraying && "lamp-on")} style={{ background: hud.spraying ? gun.color : "transparent" }} />{hud.spraying ? "Gun on" : "Gun off"}</span>}>
      <p className="type-wide text-3xl font-extrabold leading-none tabular-nums">{Math.round(paint.coverage * 100)}%</p>
      <p className="mt-1 text-sm text-muted-foreground">covered</p>
      <div className="mt-3 h-2.5 overflow-hidden rounded-[2px] bg-secondary ring-1 ring-inset ring-foreground/10">
        <div className="h-full" style={{ width: `${paint.coverage * 100}%`, background: gun.color }} />
      </div>
      <dl className="mt-3 space-y-2">
        <Line label="Sprayed" value={`${paint.usedMl.toFixed(1)} mL`} />
        {paint.faces.length > 1 && paint.faces.map((f) => <Line key={f.face} label={faceLabel(part, f.face)} value={`${Math.round(f.coverage * 100)}%`} />)}
      </dl>
      {old && <p className="sr-only">Nothing sprayed yet</p>}
    </Section>
  );
}

function LastJob({ job }: { job: FinishedJob }) {
  const { text, look } = OUTCOMES[job.outcome];
  return (
    <Section title="Last job" aside={<span className={cn("text-base font-bold", look)}>{text}</span>}>
      <dl className="space-y-2">
        <Line label="Job" value={job.name ?? "Name not recorded"} />
        <Line label="Ended" value={time(job.endedAt)} />
        <Line label="Took" value={formatDuration(job.worked)} />
        {job.glueUsed != null && <Line label="Glue used" value={formatVolume(job.glueUsed)} />}
      </dl>
      {job.saved === false && (
        <p className="mt-3 flex gap-2 rounded-md bg-warning/20 p-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning-strong" />
          The database did not answer. The bridge keeps this job and adds it to the figures later.
        </p>
      )}
    </Section>
  );
}

function Made({ reference }: { reference: string }) {
  const row = useRobots().robots?.find((r) => r.reference === reference);
  if (!row) return null;
  return (
    <Section title="Today">
      <dl className="grid grid-cols-2 gap-4">
        {([["Parts painted", row.partsToday], ["Jobs finished", row.jobsToday]] as const).map(([label, n]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="type-wide text-4xl font-extrabold leading-none tabular-nums">{n.toLocaleString()}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

const JOINTS = ["Base", "Shoulder", "Elbow", "Wrist 1", "Wrist 2", "Wrist 3"];
const TURN = 2 * Math.PI; // the joints stop after one turn either way

/** Where the tool is and how far every joint is turned. Written straight into the page ten times per second. */
function Arm({ pose }: { pose: React.RefObject<RobotPose | null> }) {
  const tool = useRef<(HTMLElement | null)[]>([]);
  const bars = useRef<(HTMLElement | null)[]>([]);
  const angles = useRef<(HTMLElement | null)[]>([]);
  useEffect(() => {
    const show = () => {
      const p = pose.current;
      if (!p) return;
      p.tcp.slice(0, 3).forEach((v, i) => tool.current[i] && (tool.current[i]!.textContent = (v * 1000).toFixed(0)));
      p.q.forEach((v, i) => {
        if (bars.current[i]) bars.current[i]!.style.left = `${Math.max(0, Math.min(100, 50 + (v / TURN) * 50))}%`;
        if (angles.current[i]) angles.current[i]!.textContent = `${((v * 180) / Math.PI).toFixed(0)}°`;
      });
    };
    show();
    const id = setInterval(show, 100);
    return () => clearInterval(id);
  }, [pose]);
  return (
    <Section title="Arm">
      <dl className="grid grid-cols-3 gap-3">
        {["X", "Y", "Height"].map((label, i) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-sm text-muted-foreground">{label}, mm</dt>
            <dd ref={(el) => void (tool.current[i] = el)} className="text-xl font-bold leading-tight tabular-nums">–</dd>
          </div>
        ))}
      </dl>
      <ul className="mt-4 space-y-1.5" aria-label="Joints">
        {JOINTS.map((name, i) => (
          <li key={name} className="grid grid-cols-[4.5rem_minmax(0,1fr)_3rem] items-center gap-2 text-sm">
            <span className="text-muted-foreground">{name}</span>
            <span aria-hidden className="relative h-4 border-x border-input">
              <span className="absolute inset-x-0 top-1/2 h-px bg-input" />
              <span className="absolute left-1/2 top-1/2 h-2 w-px -translate-y-1/2 bg-input" />
              <span ref={(el) => void (bars.current[i] = el)} className="absolute top-0 h-4 w-1.5 -translate-x-1/2 rounded-[1px] bg-foreground" style={{ left: "50%" }} />
            </span>
            <span ref={(el) => void (angles.current[i] = el)} className="text-right font-semibold tabular-nums">–</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** The time, with the date when it was not today. */
const time = (ms: number) => {
  const d = new Date(ms);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
};

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-right font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
