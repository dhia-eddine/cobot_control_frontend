"use client";
import { useRef } from "react";
import { Loader2, Square } from "lucide-react";
import { DESK, useDesk } from "@/hooks/use-desk";
import { requestStop, useStopping } from "@/lib/stopping";
import { cn } from "@/lib/utils";

/** Stops one robot from a page that is not its own, or that could not be shown. EmergencyAlarms speaks up when it does not work. */
export default function StopRobot({ reference, onStopped, label = "Stop", className }: { reference: string; onStopped?: () => void; label?: string; className?: string }) {
  const phase = useStopping()[reference]?.phase;
  const waiting = phase === "sent" || phase === "late";
  return (
    <>
      <button
        type="button"
        onClick={async () => (await requestStop(reference)) && onStopped?.()}
        aria-label={`Stop ${reference}`}
        className={cn("flex h-11 shrink-0 items-center justify-center gap-2 rounded-md bg-stop px-4 font-bold text-white outline-none hover:bg-stop/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 [&_svg]:size-4", className)}
      >
        {waiting ? <Loader2 className="motion-safe:animate-spin" /> : <Square className="fill-current" />} {label}
      </button>
      {phase === "done" && (
        <p role="status" className="w-full basis-full text-sm font-semibold">
          {reference} has stopped.
        </p>
      )}
    </>
  );
}

/** Takes the place of the control bar while the robot's page is loading, or could not be shown. */
export function StopBar({ reference }: { reference: string }) {
  const desk = useRef<HTMLElement>(null);
  useDesk(desk);
  return (
    <section ref={desk} aria-label="Job controls" className={cn(DESK, "flex flex-wrap items-center justify-end gap-x-6 gap-y-2 bg-stage-raised p-3 text-stage-foreground sm:px-6")}>
      <StopRobot reference={reference} className="type-wide order-last h-16 min-w-44 text-xl font-extrabold focus-visible:ring-white max-sm:w-full [&_svg]:size-5" />
    </section>
  );
}
