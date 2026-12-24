"use client";
import { useRoomSignal, Wall } from "@/components/shell/Room";
import { StopBar } from "@/components/shell/StopRobot";
import { WallWord } from "@/components/shell/WallWord";

/** A page that cannot be shown says so on the wall. `robot`: the one it was about, which keeps its Stop. */
export function WallMessage({ word, children, actions, robot, busy }: { word: string; children?: React.ReactNode; actions?: React.ReactNode; robot?: string | null; busy?: boolean }) {
  useRoomSignal("off");
  return (
    <div data-room="off" aria-busy={busy} className="relative flex min-h-[calc(100dvh-4rem-var(--moving,0px))] flex-col text-room-ink">
      <Wall signal="off" className="fixed -z-10" />
      <h1 className="sr-only">{word}</h1>
      <div className="flex-1 px-4 pt-2 sm:px-6 lg:px-8">
        <WallWord text={word} max={260} className="h-[34dvh] max-w-5xl" />
        {children && <div role="alert" className="mt-6 max-w-xl text-lg font-medium leading-snug">{children}</div>}
        {actions && <div className="mt-6 flex flex-wrap gap-3 text-foreground">{actions}</div>}
      </div>
      {robot && <StopBar reference={robot} />}
    </div>
  );
}
