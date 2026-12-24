import { Badge, type BadgeProps } from "@/components/ui/badge";
import { describe, type Condition, type JobStatus, type Tone } from "@/lib/robot-state";
import { cn } from "@/lib/utils";

const VARIANT: Record<Tone, BadgeProps["variant"]> = { ok: "success", busy: "secondary", warning: "warning", danger: "destructive", off: "secondary" };
const DOT: Record<Tone, string> = { ok: "bg-success", busy: "bg-muted-foreground", warning: "bg-warning", danger: "bg-destructive", off: "bg-muted-foreground/50" };

function Status({ tone, label, pulse }: { tone: Tone; label: string; pulse?: boolean }) {
  return (
    <Badge variant={VARIANT[tone]} className="whitespace-nowrap">
      <span className={cn("size-1.5 rounded-full", DOT[tone], pulse && "motion-safe:animate-pulse")} />
      {label}
    </Badge>
  );
}

/** The state of the arm, from the live connection. */
export function RobotBadge({ connected, condition }: { connected: boolean; condition: Condition | null }) {
  const { label, tone } = connected ? describe(condition) : { label: "Unknown", tone: "off" as const };
  return <Status tone={tone} label={label} />;
}

/** What a robot is doing, from the last report of the bridge to the backend. */
export function StatusBadge({ online, status }: { online: boolean; status: JobStatus | null }) {
  if (!online) return <Status tone="off" label="Offline" />;
  if (status === "running") return <Status tone="ok" label="Running" pulse />;
  if (status === "paused") return <Status tone="warning" label="Paused" />;
  return <Status tone="ok" label="Online" />;
}
