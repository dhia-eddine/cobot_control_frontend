"use client";
import { useState } from "react";
import { Activity, ArrowDownUp, Circle, CircleX, Crosshair, Infinity as InfinityIcon, LocateFixed, MapPin, Minus, Pencil, Plus, Square, Tornado, TriangleAlert } from "lucide-react";
import NumberField from "@/components/trajectory/NumberField";
import WaypointTable from "@/components/trajectory/WaypointTable";
import { Button } from "@/components/ui/button";
import { Segmented, Tile } from "@/components/ui/segmented";
import { PATTERNS, toWaypoint, type PatternKind, type PatternParams } from "@/lib/trajectory/patterns";
import { cn } from "@/lib/utils";
import type { Work } from "./useWork";

const ICONS: Record<PatternKind, React.ReactNode> = {
  square: <Square />,
  circle: <Circle />,
  raster: <Activity />,
  spiral: <Tornado />,
  figure8: <InfinityIcon />,
  pickplace: <ArrowDownUp />,
};
const FIELDS: Partial<Record<keyof PatternParams, { label: string; unit?: string; step: number; min: number; max: number }>> = {
  depth: { label: "Depth", unit: "mm", step: 10, min: 0, max: 600 },
  points: { label: "Points", step: 1, min: 3, max: 72 },
  rows: { label: "Passes", step: 1, min: 2, max: 20 },
  turns: { label: "Turns", step: 0.5, min: 0.5, max: 8 },
  drop: { label: "Height drop", unit: "mm", step: 10, min: -300, max: 300 },
  lift: { label: "Lift height", unit: "mm", step: 10, min: 10, max: 300 },
};
const AXES = ["x", "y", "z"] as const;

export function PanelSection({ title, action, children }: { title?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="px-5 py-6">
      {title && (
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold leading-none">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
const Hint = ({ children }: { children: React.ReactNode }) => <p className="mt-2.5 text-sm leading-snug text-muted-foreground">{children}</p>;

/** A shape with a size and a place. */
export function PatternPanel({ work }: { work: Work }) {
  const { kind, setKind, params, setParams, robotTcp, robotLive } = work;
  const info = PATTERNS.find((p) => p.kind === kind)!;
  const set = <K extends keyof PatternParams>(k: K, v: PatternParams[K]) => setParams((p) => ({ ...p, [k]: v }));
  return (
    <>
      <PanelSection title="Shape">
        <div className="grid grid-cols-3 gap-1.5">
          {PATTERNS.map((p) => (
            <Tile key={p.kind} active={kind === p.kind} onClick={() => setKind(p.kind)} icon={ICONS[p.kind]}>
              {p.label}
            </Tile>
          ))}
        </div>
        <Hint>{info.description}</Hint>
      </PanelSection>
      <PanelSection title="Size">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label={info.sizeLabel} unit="mm" step={10} min={10} max={800} value={params.size} onChange={(v) => set("size", v)} />
          {info.fields
            .filter((f) => f !== "size" && f !== "closed")
            .map((f) => {
              const m = FIELDS[f]!;
              return <NumberField key={f} label={m.label} unit={m.unit} step={m.step} min={m.min} max={m.max} value={params[f] as number} onChange={(v) => set(f, v as never)} />;
            })}
        </div>
        {info.fields.includes("closed") && (
          <label className="mt-4 flex items-center gap-2.5 text-sm font-semibold">
            <input type="checkbox" className="size-5 accent-foreground" checked={params.closed} onChange={(e) => set("closed", e.target.checked)} />
            Return to the start point
          </label>
        )}
      </PanelSection>
      <PanelSection title="Centre">
        <div className="grid grid-cols-3 gap-3">
          {AXES.map((a) => (
            <NumberField key={a} label={a === "z" ? "Height" : a.toUpperCase()} unit="mm" step={10} value={params.center[a] * 1000} onChange={(mm) => set("center", { ...params.center, [a]: mm / 1000 })} />
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          className="mt-3 w-full"
          disabled={!robotLive}
          title={robotLive ? undefined : "The robot is not connected"}
          onClick={() => robotTcp && set("center", { x: robotTcp[0], y: robotTcp[1], z: robotTcp[2] })}
        >
          <Crosshair /> Where the robot&apos;s tool is now
        </Button>
        <Hint>Measured from the robot&apos;s base. The grid on the floor has squares of 100 mm.</Hint>
      </PanelSection>
      <ToolDirection work={work} note="For every point of the shape." />
    </>
  );
}

/** Point after point: typed, dragged in the picture, or taken from the real arm. */
export function PointsPanel({ work }: { work: Work }) {
  const { customPoints, draft, setDraft, draftWaypoint, draftIssues, draftBad, addPoint, robotTcp, robotLive } = work;
  const [step, setStep] = useState(10); // mm
  const n = customPoints.length + 1;
  const last = customPoints[customPoints.length - 1];
  const distance = draft && last ? Math.hypot(draft.x - last.x, draft.y - last.y, draft.z - last.z) : null;
  const nudge = (axis: (typeof AXES)[number], sign: 1 | -1) => setDraft((d) => d && { ...d, [axis]: Math.round((d[axis] + (sign * step) / 1000) * 1e4) / 1e4 });
  return (
    <>
      <PanelSection title={`New point ${n}`}>
        <form
          noValidate // amounts between two steps are fine; the checks decide
          onSubmit={(e) => {
            e.preventDefault();
            if (draftWaypoint && !draftBad) addPoint(draftWaypoint); // the marker stays, ready to be moved to the next place
          }}
        >
          <div className="grid grid-cols-3 gap-3">
            {AXES.map((a) => (
              <div key={a}>
                <NumberField
                  label={a === "z" ? "Height" : a.toUpperCase()}
                  ariaLabel={`New point ${a.toUpperCase()} in millimetres`}
                  unit="mm"
                  step={step}
                  value={(draft?.[a] ?? 0) * 1000}
                  invalid={draftBad}
                  onChange={(mm) => setDraft((d) => d && { ...d, [a]: mm / 1000 })}
                />
                <div className="mt-1 grid grid-cols-2 gap-1">
                  {([-1, 1] as const).map((sign) => (
                    <button key={sign} type="button" aria-label={`${a.toUpperCase()} ${sign < 0 ? "minus" : "plus"} ${step} mm`} onClick={() => nudge(a, sign)} className="flex h-10 items-center justify-center rounded-[4px] bg-secondary outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4">
                      {sign < 0 ? <Minus /> : <Plus />}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <Segmented label="Step" value={String(step)} onChange={(v) => setStep(Number(v))} options={["1", "10", "50"].map((v) => ({ value: v, label: `${v} mm` }))} className="mt-3" />

          <div className="mt-3 min-h-6 space-y-1 text-sm">
            {distance !== null && distance < 0.0005 && <p className="font-semibold text-warning-strong">Same place as point {customPoints.length}. Move it first.</p>}
            {distance !== null && distance >= 0.0005 && (
              <p className="text-muted-foreground">
                {(distance * 1000).toFixed(0)} mm from point {customPoints.length}, {(distance / 0.08).toFixed(1)} s
              </p>
            )}
            {draftIssues.map((i) => (
              <p key={i.message} className={cn("flex gap-1.5 font-semibold", i.severity === "error" ? "text-destructive" : "text-warning-strong")}>
                {i.severity === "error" ? <CircleX className="mt-0.5 size-4 shrink-0" /> : <TriangleAlert className="mt-0.5 size-4 shrink-0" />}
                {i.message.replace(/^Points? [\d–, ]+: /, "")}
              </p>
            ))}
          </div>
          <Button type="submit" size="lg" disabled={!draft || draftBad} className="mt-3 w-full">
            <Plus /> Add point {n}
          </Button>
        </form>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" size="sm" disabled={!robotLive} title={robotLive ? undefined : "The robot is not connected"} onClick={() => robotTcp && setDraft({ x: robotTcp[0], y: robotTcp[1], z: robotTcp[2] })}>
            <Crosshair /> Robot&apos;s tool
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={!last} onClick={() => last && setDraft({ x: last.x, y: last.y, z: last.z })}>
            <LocateFixed /> Last point
          </Button>
        </div>
      </PanelSection>
      <PanelSection title="Teach with the real arm">
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={!robotLive}
          onClick={() => robotTcp && addPoint(toWaypoint({ x: robotTcp[0], y: robotTcp[1], z: robotTcp[2] }, { rx: robotTcp[3], ry: robotTcp[4], rz: robotTcp[5] }))}
        >
          <MapPin /> Add where the arm is now
        </Button>
        <Hint>{robotLive ? "Move the arm with Freedrive or from its own screen, then add the point. It keeps the direction of the tool." : "The robot is not connected."}</Hint>
      </PanelSection>
      <ToolDirection work={work} note="For new points. Taught points keep the direction of the real tool." />
    </>
  );
}

function ToolDirection({ work, note }: { work: Work; note: string }) {
  return (
    <PanelSection title="Direction of the tool">
      <Segmented
        label="Direction of the tool"
        value={work.orientationMode}
        onChange={work.setOrientationMode}
        options={[
          { value: "down", label: "Straight down" },
          { value: "robot", label: "As the arm now", disabled: !work.robotLive, title: work.robotLive ? undefined : "The robot is not connected" },
        ]}
      />
      <Hint>{note}</Hint>
    </PanelSection>
  );
}

export function PointList({ work }: { work: Work }) {
  const { mode, points, errorIndexes, remember, setCustomPoints, patternPoints, setMode, setNameEdited } = work;
  return (
    <PanelSection
      title={`${points.length} ${points.length === 1 ? "point" : "points"}`}
      action={
        mode === "pattern" && points.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              remember("list");
              setCustomPoints(patternPoints);
              setMode("custom");
              setNameEdited(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-[3px] text-sm font-semibold text-brand underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Pencil className="size-3.5" /> Edit them one by one
          </button>
        ) : undefined
      }
    >
      <WaypointTable
        points={points}
        editable={mode === "custom"}
        onChange={(next) => {
          remember("type");
          setCustomPoints(next);
        }}
        errorIndexes={errorIndexes}
      />
    </PanelSection>
  );
}
