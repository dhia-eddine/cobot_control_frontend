"use client";
import { useMemo } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { CircleCheck, CircleX, Pencil } from "lucide-react";
import type { Trajectory } from "@/app/(pages)/cobots/[reference]/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { checkPath, PAINT_LIMITS, pathIsClear } from "@/lib/paint/clearance";
import { estimatePaint, formatVolume } from "@/lib/paint/deposit";
import { partLabel } from "@/lib/paint/parts";
import { analyzeTrajectory } from "@/lib/trajectory/safety";
import WaypointTable from "./WaypointTable";

const Trajectory3DViewer = dynamic(() => import("@/components/Trajectory3DViewer"), { ssr: false });

/** Read-only look at a saved trajectory, exactly as the robot would run it. */
export default function TrajectoryDialog({ trajectory, editHref, onClose }: { trajectory: Trajectory; editHref: string; onClose: () => void }) {
  const { configuration: points, paint } = trajectory;
  const { analysis, problems, badIndexes, glue } = useMemo(() => {
    const analysis = analyzeTrajectory(points, null, null, paint ? PAINT_LIMITS : undefined);
    const errors = analysis.issues.filter((i) => i.severity === "error");
    const problems = errors.map((i) => i.message);
    const bad = errors.flatMap((i) => i.indexes);
    if (paint) {
      const c = checkPath(paint.part, points);
      if (!pathIsClear(c)) {
        problems.push("The arm or the gun could hit something, or get stuck, on this path. Open it in the editor and save it again before running it");
        bad.push(...c.collisions, ...c.unreachable, ...c.flips);
      }
    }
    const glue = paint ? estimatePaint(paint.part, paint.gun, { waypoints: points, spray: paint.spray }, paint.strokes) : null;
    return { analysis, problems, badIndexes: new Set(bad), glue };
  }, [points, paint]);

  const stats: [string, string][] = [
    ["Waypoints", String(points.length)],
    ["Path length", `${(analysis.pathLength * 1000).toFixed(0)} mm`],
    ["Duration", `~${Math.ceil(analysis.durationS)} s`],
    ...(glue ? ([["Glue", formatVolume(glue.usedMl / 1000)]] as [string, string][]) : []),
  ];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader className="pr-8">
          <DialogTitle className="leading-snug">{trajectory.name}</DialogTitle>
          <DialogDescription>
            {paint ? `Paints a ${paint.part.size} mm ${partLabel(paint.part.kind).toLowerCase()}. Press play to simulate it; the robot does not move.` : "Path of the robot's tool."}
          </DialogDescription>
        </DialogHeader>
        <div className="min-w-0 overflow-hidden rounded-lg border">
          <div className="h-[min(28rem,50vh)]">
            <Trajectory3DViewer points={points} invalidIndexes={badIndexes} paint={paint} />
          </div>
          <dl className="grid grid-cols-2 gap-px border-t bg-border sm:grid-flow-col sm:auto-cols-fr sm:grid-cols-none">
            {stats.map(([k, v]) => (
              <div key={k} className="bg-card px-4 py-2.5">
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="text-sm font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        {problems.length ? (
          <ul role="alert" className="space-y-1.5 text-sm text-red-700">
            {problems.map((p) => (
              <li key={p} className="flex gap-2">
                <CircleX size={17} className="mt-0.5 shrink-0" /> {p}
              </li>
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-2 text-sm text-emerald-700">
            <CircleCheck size={17} className="shrink-0" />{" "}
            {paint ? "The arm can follow this path without hitting the part or the table" : "All points are inside the safe workspace"}
          </p>
        )}
        <details className="min-w-0">
          <summary className="cursor-pointer text-sm font-medium">Show all {points.length} waypoints</summary>
          <div className="mt-3">
            <WaypointTable points={points} editable={false} errorIndexes={badIndexes} />
          </div>
        </details>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button asChild>
            <Link href={editHref}>
              <Pencil /> Edit
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
