import { Button } from "@/components/ui/button";
import type { CobotSocket } from "@/hooks/useCobotSocket";
import { clock, useElapsed } from "@/hooks/use-elapsed";
import type { NextStep } from "./next-step";
import type { Run } from "./useRun";

/** The state on the tabs that do not show the room: the same words and the same colour, in one line. */
export default function StateLine({ step, robot, run }: { step: NextStep; robot: CobotSocket; run: Run }) {
  const { job, status } = robot;
  const elapsed = useElapsed(job?.clockFrom ?? null, status === "running");
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 pb-4 pt-1 text-room-ink sm:px-6">
      <p role="status" className="type-wide text-3xl font-extrabold leading-none tracking-tight sm:text-5xl">{step.title}</p>
      {job && <span className="type-wide text-2xl font-extrabold tabular-nums sm:text-4xl" aria-label="Time at work">{clock(elapsed)}</span>}
      <p className="min-w-0 flex-1 basis-64 font-medium">{job ? [job.name ?? "Unnamed job", job.point ? `point ${job.point} of ${job.count}` : "moving to the start"].join(", ") : step.text}</p>
      {step.action && (
        <Button size="lg" disabled={run.sending} onClick={step.action.run} className="bg-room-ink text-room hover:bg-room-ink/85">
          {step.action.label}
        </Button>
      )}
    </div>
  );
}
