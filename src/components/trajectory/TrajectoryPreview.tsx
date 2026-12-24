"use client";
import { useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { TriangleAlert } from "lucide-react";
import type { Trajectory } from "@/app/(pages)/cobots/[reference]/types";
import { WallWord } from "@/components/shell/WallWord";
import type { Insets } from "@/components/stage/engine";
import type { StageHandle, StageHud, View } from "@/components/stage/Stage";
import { useIsDark } from "@/hooks/use-media";
import { formatDuration } from "@/lib/kpi";
import { formatVolume } from "@/lib/paint/deposit";
import { partLabel } from "@/lib/paint/parts";
import { glueNeeded } from "@/lib/paint/plan";
import { analyzeTrajectory } from "@/lib/trajectory/safety";
import { pathSeconds } from "@/lib/trajectory/timing";
import { cn } from "@/lib/utils";
import Transport from "./Transport";

const Stage = dynamic(() => import("@/components/stage/Stage"), { ssr: false });
const INSETS: Insets = { top: 96, right: 28, bottom: 20, left: 28 };
const VIEWS: { id: View; label: string }[] = [
  { id: "wide", label: "Whole arm" },
  { id: "close", label: "Close up" },
  { id: "top", label: "Top" },
];

/** A saved job as the arm would do it, with its name on the wall. */
export default function TrajectoryPreview({ trajectory, problem, actions, className }: { trajectory: Trajectory; problem: string | null; actions: React.ReactNode; className?: string }) {
  const { configuration: points, paint, name } = trajectory;
  const stage = useRef<StageHandle>(null);
  const [hud, setHud] = useState<StageHud | null>(null);
  const [view, setView] = useState<View>("wide");
  const [shot, setShot] = useState(0);
  const dark = useIsDark();
  const facts = useMemo(() => {
    const length = analyzeTrajectory(points, null, null, { maxStep: 1 }).pathLength;
    return [
      ["Takes about", formatDuration(pathSeconds(points))],
      ["Length", length >= 1 ? `${length.toFixed(2)} m` : `${(length * 1000).toFixed(0)} mm`],
      ["Points", String(points.length)],
      ...(paint ? [["Glue", formatVolume(glueNeeded(points, paint))], ["Paints a", `${paint.part.size} mm ${partLabel(paint.part.kind).toLowerCase()}`]] : []),
    ];
  }, [points, paint]);

  return (
    <section aria-label={name} data-room="ready" className={cn("room-wall relative flex flex-col overflow-hidden text-room-ink", className)}>
      <div className="pointer-events-none absolute inset-x-6 top-5 h-[34%]">
        <WallWord text={name} max={190} className="h-full" />
      </div>
      <h2 className="sr-only">{name}</h2>
      <div className="relative min-h-0 flex-1">
        <Stage ref={stage} points={points} paint={paint} follow="job" room={`preview-${dark}`} insets={INSETS} view={view} shot={shot} onHud={setHud} className="absolute inset-0" />
        <div role="group" aria-label="View" className="absolute bottom-2 right-4 flex">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={view === v.id}
              onClick={() => {
                setView(v.id);
                setShot((n) => n + 1);
              }}
              className={cn("h-10 rounded-[4px] px-2.5 text-sm font-semibold outline-none hover:bg-room-ink/10 focus-visible:ring-2 focus-visible:ring-room-ink", view === v.id && "underline decoration-2 underline-offset-[6px]")}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>
      <div className="relative space-y-4 px-6 pb-6">
        {problem && (
          <p role="alert" className="flex gap-2 rounded-[4px] bg-warning px-4 py-3 text-sm font-semibold text-warning-foreground">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {problem}
          </p>
        )}
        <Transport hud={hud} stage={stage} points={points} spray={paint?.spray} color={paint?.gun.color} />
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <dl className="flex flex-wrap gap-x-7 gap-y-2">
            {facts.map(([k, v]) => (
              <div key={k} className="flex flex-col-reverse">
                <dt className="text-sm opacity-75">{k}</dt>
                <dd className="text-lg font-bold leading-tight tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-2">{actions}</div>
        </div>
      </div>
    </section>
  );
}
