"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { CircleDashed, Maximize2, Minimize2, Square } from "lucide-react";
import { Boundary } from "@/components/feedback/Boundary";
import { WallWord } from "@/components/shell/WallWord";
import type { StageHud, View } from "@/components/stage/Stage";
import type { Insets } from "@/components/stage/engine";
import { Button } from "@/components/ui/button";
import type { CobotSocket } from "@/hooks/useCobotSocket";
import { clock, useElapsed } from "@/hooks/use-elapsed";
import { useFullscreen } from "@/hooks/use-fullscreen";
import { useIsDark, useIsWide, useMedia } from "@/hooks/use-media";
import { cn } from "@/lib/utils";
import type { NextStep } from "./next-step";
import RobotPanel from "./RobotPanel";
import type { Cobot, Kpi } from "./types";
import type { Run } from "./useRun";

// Three.js runs client-side only
const Stage = dynamic(() => import("@/components/stage/Stage"), { ssr: false });

export const VIEWS: { id: View; label: string }[] = [
  { id: "wide", label: "Whole arm" },
  { id: "close", label: "Close up" },
  { id: "front", label: "Front" },
  { id: "side", label: "Side" },
  { id: "top", label: "Top" },
];

// The state stands behind the arm on the left, the panel covers the right
const WIDE: Insets = { top: 128, right: 392, bottom: 40, left: 300 };
const SNUG: Insets = { top: 96, right: 376, bottom: 190, left: 24 };
const FULL: Insets = { top: 40, right: 40, bottom: 120, left: 40 };
const NARROW: Insets = { top: 12, right: 12, bottom: 52, left: 12 };

interface Props {
  cobot: Cobot;
  robot: CobotSocket;
  run: Run;
  step: NextStep;
  /** The newest job in the database. */
  lastSaved: Kpi | null;
  onOpenGlue: () => void;
}

/** The robot as it stands now, in a room that has the colour of its state. */
export default function RunView({ cobot, robot, run, step, lastSaved, onOpenGlue }: Props) {
  const { job, status } = robot;
  const wide = useIsWide(), roomy = useMedia("(min-width: 1280px)"), dark = useIsDark();
  const [view, setView] = useState<View>("wide");
  const [shot, setShot] = useState(0);
  const [reach, setReach] = useState(false);
  const [hud, setHud] = useState<StageHud | null>(null);
  const screen = useFullscreen();
  const elapsed = useElapsed(job?.clockFrom ?? null, status === "running");
  const known = !!robot.condition;
  const alarmed = step.signal === "stop";
  // Whoever is called to a fault has to see the whole arm
  useEffect(() => {
    if (!alarmed) return;
    setView("wide");
    setShot((n) => n + 1);
  }, [alarmed]);

  return (
    <div className="relative lg:h-full">
      <div ref={screen.ref} data-room={step.signal} className={cn("relative flex flex-col text-room-ink lg:absolute lg:block lg:inset-x-0 lg:bottom-0 lg:-top-16", screen.full && "room-wall fixed inset-0 z-[60] lg:fixed lg:inset-0", screen.full && step.signal === "off" && "hatched-room")}>
        {/* What the robot is doing, as large as the wall. The arm stands in front of it, except when it is an alarm */}
        <div className={cn("pointer-events-none px-4 pt-2 sm:px-6 lg:absolute lg:inset-0 lg:px-8 lg:pt-20", alarmed && "z-10", !screen.full && "lg:pr-[25rem]")}>
          <WallWord text={step.title} className="h-24 sm:h-36 lg:h-[46%]" />
          <p role="status" className="sr-only">{step.title}</p>
        </div>

        <div className="relative order-last h-[46dvh] min-h-72 lg:absolute lg:inset-0 lg:h-auto">
          <Boundary>
            <Stage
              points={run.shown?.configuration ?? []}
              paint={run.shown?.paint}
              livePoseRef={robot.livePoseRef}
              follow="robot"
              room={`${step.signal}-${dark}`}
              insets={screen.full ? FULL : roomy ? WIDE : wide ? SNUG : NARROW}
              view={view}
              shot={shot}
              reach={reach}
              progress={job ? job.point : null}
              ring={job ? (job.count ? Math.max(0, job.point - 1) / job.count : 0) : null}
              onHud={setHud}
              className="absolute inset-0"
            />
          </Boundary>
          <div role="group" aria-label="View" className="absolute inset-x-2 bottom-1.5 z-10 flex items-center gap-0.5 overflow-x-auto [scrollbar-width:none] sm:inset-x-4 lg:bottom-4 lg:left-6 lg:right-[26rem]">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={view === v.id}
                onClick={() => {
                  setView(v.id);
                  setShot((n) => n + 1);
                }}
                className={cn(VIEW, view === v.id && "underline decoration-2 underline-offset-[6px]")}
              >
                {v.label}
              </button>
            ))}
            <span aria-hidden className="mx-1 h-5 w-px bg-room-ink/30" />
            <button type="button" aria-pressed={reach} onClick={() => setReach((r) => !r)} title="The space the arm reaches with this job" className={cn(VIEW, reach && "underline decoration-2 underline-offset-[6px]")}>
              <CircleDashed /> Reach
            </button>
            <button type="button" onClick={screen.toggle} className={VIEW}>
              {screen.full ? <Minimize2 /> : <Maximize2 />} {screen.full ? "Leave full screen" : "Full screen"}
            </button>
          </div>
        </div>

        <div className={cn("relative z-10 px-4 pt-3 sm:px-6 lg:pointer-events-none lg:absolute lg:bottom-16 lg:left-8 lg:w-[calc(100%-28rem)] lg:p-0 xl:bottom-auto xl:top-[calc(46%+3.25rem)] xl:w-72", screen.full && "lg:bottom-28 xl:bottom-28 xl:top-auto")}>
          {job && (
            <p className="mb-2">
              <span className="type-wide block text-6xl font-extrabold leading-none tabular-nums" aria-label="Time at work">{clock(elapsed)}</span>
              <span className="mt-2 block text-lg font-bold leading-snug">{job.name ?? "Unnamed job"}</span>
            </p>
          )}
          <p className="text-lg font-medium leading-snug">{step.text}</p>
          {step.action && (
            <Button size="lg" disabled={run.sending} onClick={step.action.run} className="pointer-events-auto mt-4 h-16 bg-room-ink px-8 text-xl font-bold text-room hover:bg-room-ink/85">
              {step.action.label}
            </Button>
          )}
        </div>
        {screen.full && (
          <button type="button" onClick={run.stop} className="type-wide absolute bottom-6 right-6 z-20 flex h-20 items-center gap-3 rounded-[4px] bg-stop px-12 text-2xl font-extrabold text-white outline-none ring-4 ring-white hover:bg-stop/90 focus-visible:ring-8">
            <Square className="size-6 fill-current" /> Stop
          </button>
        )}
      </div>

      <RobotPanel cobot={cobot} robot={robot} run={run} hud={known ? hud : null} lastSaved={lastSaved} onOpenGlue={onOpenGlue} />
    </div>
  );
}

const VIEW = "flex h-10 shrink-0 items-center gap-1.5 rounded-[4px] px-2.5 text-sm font-semibold outline-none hover:bg-room-ink/10 focus-visible:ring-2 focus-visible:ring-room-ink [&_svg]:size-4";
