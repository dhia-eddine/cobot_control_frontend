import { CircleCheck, CircleDashed, OctagonAlert, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { TankState } from "@/hooks/useGlue";
import { cn } from "@/lib/utils";
import { Liquid } from "./Liquid";

const LABELS: Record<TankState, { text: string; icon: React.ReactNode; variant: "success" | "warning" | "destructive" | "secondary" }> = {
  ok: { text: "Good", icon: <CircleCheck />, variant: "success" },
  low: { text: "Low", icon: <TriangleAlert />, variant: "warning" },
  empty: { text: "Empty", icon: <OctagonAlert />, variant: "destructive" },
  unset: { text: "Not filled yet", icon: <CircleDashed />, variant: "secondary" },
};

export function TankBadge({ state }: { state: TankState }) {
  const s = LABELS[state];
  return (
    <Badge variant={s.variant} className="shrink-0 whitespace-nowrap [&_svg]:size-3">
      {s.icon}
      {s.text}
    </Badge>
  );
}

/** A small tank in a dialog. `level` and `ghost` go from 0 to 1. */
export default function TankView({ color, level, ghost, className }: { color: string; level: number; ghost?: number; className?: string }) {
  return (
    <div aria-hidden className={cn("relative overflow-hidden rounded-[4px] bg-secondary ring-1 ring-inset ring-foreground/15", className)}>
      {ghost !== undefined && ghost > level && (
        <div className="absolute inset-x-0 bottom-0 border-t-2 border-dashed border-foreground/50 opacity-40 transition-[height] duration-500" style={{ height: `${Math.min(1, ghost) * 100}%`, background: color }} />
      )}
      <Liquid color={color} level={level} />
      {[25, 50, 75].map((t) => (
        <span key={t} className="absolute right-0 h-px w-3 bg-foreground/50" style={{ bottom: `${t}%` }} />
      ))}
    </div>
  );
}
