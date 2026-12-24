"use client";
import { useId, useMemo } from "react";
import type { Waypoint } from "@/lib/trajectory/patterns";
import { arrivalTimes } from "@/lib/trajectory/timing";
import { cn } from "@/lib/utils";

interface Props {
  points: Waypoint[];
  /** Gun on or off per point, and the colour of the glue. */
  spray?: boolean[];
  color?: string;
  /** Seconds that are done. */
  time: number;
  /** Makes it a slider. */
  onSeek?: (seconds: number) => void;
  /** Seconds the mark takes to a new place, for progress that comes in steps. */
  glide?: number;
  className?: string;
}

/**
 * A job over time: how high the tool is, and below it when the gun is on. The part that is done is solid. So the shape
 * of the job is its progress bar.
 */
export function JobStrip({ points, spray, color, time, onSeek, glide = 0, className }: Props) {
  const clip = useId();
  const { shape, top, bars, total } = useMemo(() => {
    const times = arrivalTimes(points), total = times.at(-1) || 1;
    const zs = points.map((p) => p.z), [low, high] = [Math.min(...zs), Math.max(...zs)];
    const x = (i: number) => (times[i] / total) * 1000;
    // Heights of a flat path are drawn as a flat line half way, not as noise
    const y = (z: number) => 88 - (high - low < 0.004 ? 34 : ((z - low) / (high - low)) * 72);
    const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p.z).toFixed(1)}`).join("L");
    const bars: [number, number][] = [];
    points.forEach((_, i) => {
      if (!i || !spray?.[i]) return;
      const last = bars[bars.length - 1];
      if (last && Math.abs(last[1] - x(i - 1)) < 0.5) last[1] = x(i);
      else bars.push([x(i - 1), x(i)]);
    });
    return { shape: `M0,100L${line}L1000,100Z`, top: `M${line}`, bars, total };
  }, [points, spray]);
  const at = Math.max(0, Math.min(1, time / total)) * 1000;
  const move = glide ? { transition: `transform ${glide}s linear` } : undefined;

  return (
    <div className={cn("relative select-none text-white", className)}>
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden className={`absolute inset-x-0 top-0 w-full overflow-visible ${spray ? "h-[calc(100%-10px)]" : "h-full"}`}>
        <clipPath id={clip}>
          <rect x={-1000} y={-20} width={1000} height={140} style={{ transform: `translateX(${at}px)`, ...move }} />
        </clipPath>
        <path d={shape} fill="currentColor" opacity={0.13} />
        <path d={top} fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" opacity={0.55} />
        <g clipPath={`url(#${clip})`}>
          <path d={shape} fill="currentColor" opacity={0.85} />
        </g>
        <line x1={0} x2={0} y1={-6} y2={100} stroke="currentColor" strokeWidth={2} vectorEffect="non-scaling-stroke" style={{ transform: `translateX(${at}px)`, ...move }} opacity={time > 0 ? 1 : 0} />
      </svg>
      {/* When the gun is on */}
      {spray && <svg viewBox="0 0 1000 10" preserveAspectRatio="none" aria-hidden className="absolute inset-x-0 bottom-0 h-1.5 w-full">
        <rect width={1000} height={10} fill="currentColor" opacity={0.13} />
        {bars.map(([a, b]) => (
          <rect key={a} x={a} width={Math.max(1, b - a)} height={10} fill={color ?? "currentColor"} />
        ))}
      </svg>}
      {onSeek && (
        <input
          type="range"
          aria-label="Moment of the job"
          min={0}
          max={total}
          step={0.05}
          value={Math.min(time, total)}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="absolute inset-0 size-full cursor-ew-resize opacity-0"
        />
      )}
      {onSeek && <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[2px] outline-offset-4 [input:focus-visible+&]:outline [input:focus-visible+&]:outline-2" />}
    </div>
  );
}
