"use client";
import { useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import type { StageHandle, StageHud } from "@/components/stage/Stage";
import { clock } from "@/hooks/use-elapsed";
import type { Waypoint } from "@/lib/trajectory/patterns";
import { cn } from "@/lib/utils";
import { JobStrip } from "./JobStrip";

const SPEEDS = [1, 2, 4, 8];
const KEY = "flex h-12 shrink-0 items-center justify-center rounded-[4px] outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-stage disabled:opacity-40 [&_svg]:size-5";

/** Plays a job on the stage. Nothing here reaches the robot, and it says so. */
export default function Transport({ hud, stage, points, spray, color, waiting, className }: {
  hud: StageHud | null;
  stage: React.RefObject<StageHandle | null>;
  points: Waypoint[];
  spray?: boolean[];
  color?: string;
  /** Why it cannot be played yet. */
  waiting?: string | null;
  className?: string;
}) {
  const [speed, setSpeed] = useState(2);
  const going = hud?.state === "playing" || hud?.state === "approach";
  const ready = !waiting && points.length > 1;
  const change = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(next);
    stage.current?.setSpeed(next);
  };
  return (
    <div className={cn("flex items-center gap-3 rounded-[4px] bg-stage p-3 text-stage-foreground sm:gap-4", className)} role="group" aria-label="Simulation">
      <button
        type="button"
        onClick={() => {
          stage.current?.setSpeed(speed);
          if (going) stage.current?.pause();
          else stage.current?.play();
        }}
        disabled={!ready}
        aria-label={going ? "Pause the simulation" : "Play the simulation"}
        className={cn(KEY, "w-12 bg-white text-stage hover:bg-white/85")}
      >
        {going ? <Pause className="fill-current" /> : <Play className="translate-x-px fill-current" />}
      </button>
      <div className="min-w-0 flex-1">
        <p className="mb-1.5 flex justify-between gap-3 text-sm">
          <span className="truncate font-semibold">{waiting ?? (going ? "Simulation" : hud?.state === "done" ? "Simulation finished" : "Play a simulation. It moves nothing real")}</span>
          <span className="shrink-0 tabular-nums text-stage-muted">
            {clock(hud?.time ?? 0)} / {clock(hud?.duration ?? 0)}
          </span>
        </p>
        <JobStrip points={points} spray={spray} color={color} time={hud?.time ?? 0} onSeek={ready ? (t) => stage.current?.seek(t) : undefined} className="h-10" />
      </div>
      <button type="button" onClick={change} title="Speed of the simulation" aria-label={`Speed of the simulation: ${speed} times`} className={cn(KEY, "w-11 text-base font-bold tabular-nums hover:bg-white/10")}>
        {speed}×
      </button>
      <button type="button" onClick={() => stage.current?.reset()} disabled={!hud || hud.state === "idle"} title="Back to the start" aria-label="Back to the start" className={cn(KEY, "w-11 hover:bg-white/10 max-sm:hidden")}>
        <RotateCcw />
      </button>
    </div>
  );
}
