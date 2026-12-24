import type { Signal } from "@/lib/robot-state";
import { cn } from "@/lib/utils";

const COLOUR: Record<Signal, string> = {
  run: "bg-success lamp-on",
  ready: "bg-success",
  pause: "bg-warning",
  stop: "bg-destructive",
  act: "bg-info",
  busy: "bg-info lamp-on",
  off: "border-2 border-muted-foreground/60 bg-transparent",
};

/** The signal of a machine as a small lamp. Always next to words that say the same. */
export function Lamp({ signal, className }: { signal: Signal; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2.5 shrink-0 rounded-full", COLOUR[signal], className)} />;
}
