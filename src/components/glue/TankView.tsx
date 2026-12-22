import { CircleCheck, CircleDashed, OctagonAlert, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { TankState } from "@/hooks/useGlue";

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

/** A see-through tank with moving glue in it. `level` and `ghost` go from 0 to 1. */
export default function TankView({ color, level, ghost, className }: { color: string; level: number; ghost?: number; className?: string }) {
  const pct = Math.max(0, Math.min(1, level)) * 100;
  return (
    <div
      aria-hidden
      className={cn("relative overflow-hidden rounded-2xl border bg-gradient-to-b from-muted/40 to-muted shadow-inner", className)}
    >
      {ghost !== undefined && ghost > level && (
        <div
          className="absolute inset-x-0 bottom-0 border-t-2 border-dashed border-foreground/40 opacity-40 transition-[height] duration-500"
          style={{ height: `${Math.min(1, ghost) * 100}%`, background: color }}
        />
      )}
      {pct > 0 && (
        <div className="absolute inset-x-0 bottom-0 transition-[height] duration-700 ease-out" style={{ height: `${pct}%` }}>
          <svg viewBox="0 0 240 10" preserveAspectRatio="none" className="glue-wave absolute -top-[7px] left-0 h-2 w-[200%]">
            <path d="M0 5 Q15 0 30 5 T60 5 T90 5 T120 5 T150 5 T180 5 T210 5 T240 5 V10 H0Z" fill={color} />
          </svg>
          <div className="absolute inset-0" style={{ background: color }} />
          <div className="absolute inset-0 bg-gradient-to-r from-black/10 via-white/20 to-black/15" />
        </div>
      )}
      {[25, 50, 75].map((t) => (
        <span key={t} className="absolute right-0 h-px w-2.5 bg-foreground/25" style={{ bottom: `${t}%` }} />
      ))}
      <span className="absolute inset-y-3 left-2 w-1.5 rounded-full bg-white/50" />
    </div>
  );
}
