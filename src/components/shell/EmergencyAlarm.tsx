import { useEffect } from "react";
import { OctagonAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { settleStop, requestStop, useStopping } from "@/lib/stopping";

/** A robot did not confirm a stop: nothing matters more, so it covers the top of the screen, whatever is open. */
export function EmergencyAlarm({ robot, reason, busy, onRetry, onSettled }: {
  /** Named on pages that are not its own. */
  robot?: string;
  /** Null while there is no answer yet. */
  reason: string | null;
  busy: boolean;
  onRetry: () => void;
  onSettled: () => void;
}) {
  useEffect(() => {
    // The browser shows nothing over an element in full screen
    if (document.fullscreenElement) void document.exitFullscreen();
  }, []);
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-8 gap-y-4 bg-stop px-4 py-6 text-white shadow-2xl sm:px-8">
      <OctagonAlert aria-hidden className="size-14 shrink-0 max-sm:hidden" />
      <div className="min-w-64 flex-1">
        <p className="type-wide text-2xl font-extrabold leading-tight sm:text-4xl">Press the emergency stop button on {robot ?? "the robot"}</p>
        <p className="mt-2 font-semibold">{reason?.replace(/\s*Use the emergency stop[^.]*\./i, "") || "The robot has not confirmed the stop yet."}</p>
      </div>
      {reason !== null && (
        <div className="flex flex-wrap gap-2">
          <Button size="lg" onClick={onRetry} disabled={busy} className="bg-white text-neutral-900 hover:bg-white/85">
            Try Stop again
          </Button>
          <Button size="lg" onClick={onSettled} className="border border-white/70 bg-transparent text-white hover:bg-white/15">
            The arm stands still
          </Button>
        </div>
      )}
    </div>
  );
}

/** The alarms of every Stop that was pressed with a StopRobot button. Belongs on every page once. */
export default function EmergencyAlarms() {
  const urgent = Object.entries(useStopping()).filter(([, s]) => s.phase === "late" || s.phase === "failed");
  if (!urgent.length) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-[100] space-y-px">
      {urgent.map(([robot, s]) => (
        <EmergencyAlarm key={robot} robot={robot} reason={s.reason} busy={false} onRetry={() => requestStop(robot)} onSettled={() => settleStop(robot)} />
      ))}
    </div>
  );
}
