"use client";
import { useState } from "react";
import { CircleCheck, CircleX, Crosshair, TriangleAlert } from "lucide-react";
import type { StageHud } from "@/components/stage/Stage";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/kpi";
import { formatVolume } from "@/lib/paint/deposit";
import { faceLabel } from "@/lib/paint/parts";
import { SAFE_LIMITS } from "@/lib/trajectory/safety";
import { cn } from "@/lib/utils";
import type { Work } from "./useWork";

/** Whether this can run, what stands in its way, and what it will take. */
export default function Checks({ work, hud, className }: { work: Work; hud: StageHud | null; className?: string }) {
  const { mode, points, seconds, analysis, errors, warnings, part, gun, estimate, toolLength, droppable, dropBlocked, placeInReach, paintPlan } = work;
  const [noPlaceFor, setNoPlaceFor] = useState<unknown>(null); // the plan for which no place was found
  const simulated = hud?.paint && hud.state !== "idle" ? hud.paint : null;
  const glue = simulated ?? estimate;
  const facts: [string, string][] = [
    ["Takes about", points.length > 1 ? formatDuration(seconds) : "–"],
    ["Length", analysis.pathLength >= 1 ? `${analysis.pathLength.toFixed(2)} m` : `${(analysis.pathLength * 1000).toFixed(0)} mm`],
    ["Points", String(points.length)],
    ["Arm to start", analysis.approach !== null ? `${(analysis.approach * 1000).toFixed(0)} mm` : "–"],
  ];
  return (
    <section aria-label="Checks" className={cn("divide-y bg-card text-card-foreground", className)}>
      <div className="p-5">
        <p role="status" className={cn("type-wide flex items-start gap-2.5 text-2xl font-extrabold leading-tight", errors.length ? "text-destructive" : warnings.length ? "text-warning-strong" : "text-success")}>
          {errors.length ? <CircleX className="mt-0.5 size-6 shrink-0" /> : warnings.length ? <TriangleAlert className="mt-0.5 size-6 shrink-0" /> : <CircleCheck className="mt-0.5 size-6 shrink-0" />}
          {errors.length ? "Cannot be saved yet" : warnings.length ? "Can be saved, with a warning" : "Path is clear"}
        </p>
        {errors.length + warnings.length > 0 && (
          <ul className="mt-4 space-y-2.5 text-sm leading-snug">
            {[...errors, ...warnings].map((i, k) => (
              <li key={k} className={cn("border-l-4 pl-3", i.severity === "error" ? "border-destructive font-semibold" : "border-warning")}>{i.message}</li>
            ))}
          </ul>
        )}
        {mode === "paint" && points.length > 0 && errors.length > 0 && (
          <div className="mt-4 space-y-2">
            <Button type="button" className="w-full" onClick={() => setNoPlaceFor(placeInReach() ? null : paintPlan)}>
              <Crosshair /> Move the part into reach
            </Button>
            {droppable.length > 0 && (
              <Button type="button" variant="outline" className="h-auto min-h-10 w-full whitespace-normal" onClick={dropBlocked}>
                Leave out the {droppable.map((f) => faceLabel(part, f).toLowerCase()).join(" and ")}
              </Button>
            )}
            {noPlaceFor === paintPlan && <p role="alert" className="text-sm font-semibold text-destructive">The arm cannot do this job anywhere nearby. Make the part smaller or paint fewer sides.</p>}
          </div>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-5">
        {facts.map(([k, v]) => (
          <div key={k} className="flex flex-col-reverse">
            <dt className="text-sm text-muted-foreground">{k}</dt>
            <dd className="text-lg font-bold leading-tight tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {mode === "paint" && glue && glue.usedMl > 0 && (
        <div className="p-5">
          <h2 className="mb-3 flex items-baseline justify-between gap-3 text-base font-bold">
            Glue <span className="text-sm font-normal text-muted-foreground">{simulated ? "so far, in the simulation" : "for one part"}</span>
          </h2>
          <div className="grid grid-cols-2 gap-4">
            <p>
              <span className="type-wide block text-3xl font-extrabold leading-none tabular-nums">{Math.round(glue.coverage * 100)}%</span>
              <span className="text-sm text-muted-foreground">covered</span>
            </p>
            <p>
              <span className="type-wide block text-3xl font-extrabold leading-none tabular-nums">{glue.usedMl.toFixed(1)}</span>
              <span className="text-sm text-muted-foreground">mL sprayed</span>
            </p>
          </div>
          <div className="mt-3 h-2.5 overflow-hidden rounded-[2px] bg-secondary ring-1 ring-inset ring-foreground/10">
            <div className="h-full" style={{ width: `${glue.coverage * 100}%`, background: gun.color }} />
          </div>
          <dl className="mt-4 space-y-1.5 text-sm">
            {glue.faces.length > 1 && glue.faces.map((f) => <Row key={f.face} k={faceLabel(part, f.face)} v={`${Math.round(f.coverage * 100)}%`} />)}
            <Row k="On the part" v={formatVolume(glue.onPartMl / 1000)} />
            <Row k="Lost as mist" v={formatVolume((glue.usedMl - glue.onPartMl) / 1000)} />
            <Row k="Film" v={`${glue.thickness.toFixed(0)} of ${gun.target} µm`} />
            <Row k="Gun on" v={`${glue.sprayS.toFixed(1)} s`} />
          </dl>
        </div>
      )}
      <p className="p-5 text-sm leading-snug text-muted-foreground">
        The tool stays at least {SAFE_LIMITS.minRadius * 1000} mm from the base and {SAFE_LIMITS.minZ * 1000} to {SAFE_LIMITS.maxZ * 1000} mm high, and moves in straight lines at 80 mm/s.{" "}
        {mode === "paint"
          ? "20% of the glue is counted as lost. Check the flow against your real gun."
          : toolLength ? `Checked with a tool of ${(toolLength * 1000).toFixed(0)} mm.` : toolLength === 0 ? "Checked without a tool." : "Checked without a tool: its length is not set for this robot."}
      </p>
    </section>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex items-baseline justify-between gap-3">
    <dt className="text-muted-foreground">{k}</dt>
    <dd className="font-semibold tabular-nums">{v}</dd>
  </div>
);
