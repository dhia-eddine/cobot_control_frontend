"use client";
import { useMemo, useState } from "react";
import { Lamp } from "@/components/robot/Lamp";
import type { Kpi } from "@/app/(pages)/cobots/[reference]/types";
import { formatDuration, jobSeconds, outcomeOf, OUTCOMES } from "@/lib/kpi";
import { jobTape } from "@/lib/tape";
import { cn } from "@/lib/utils";

const FILL = { completed: "bg-success", stopped: "bg-warning", failed: "bg-destructive" };
const at = (d: Date | string) => new Date(d).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

/** When the robot worked and when it stood still: one row per day, one block per job. */
export default function JobTape({ jobs, from, to, compact }: { jobs: Kpi[]; from: Date; to: Date; /** One day under other figures: no legend. */ compact?: boolean }) {
  const { days, hours } = useMemo(() => jobTape(jobs, from, to), [jobs, from, to]);
  const [hover, setHover] = useState<{ job: Kpi; left: number; day: string } | null>(null);
  const [first, last] = [hours[0], hours[hours.length - 1]];
  const place = (h: number) => `${((h - first) / (last - first)) * 100}%`;

  return (
    <div>
      {!compact && <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
        {(["completed", "stopped", "failed"] as const).map((o) => (
          <li key={o} className="flex items-center gap-2">
            <Lamp signal={OUTCOMES[o].signal} className="rounded-[2px]" /> {OUTCOMES[o].text}
          </li>
        ))}
      </ul>}
      <div className="grid grid-cols-[4.6rem_minmax(0,1fr)_2.5rem] sm:grid-cols-[6rem_minmax(0,1fr)_3rem] gap-x-3" onMouseLeave={() => setHover(null)}>
        {days.map((d) => (
          <div key={d.key} className="contents">
            <span className={cn("flex items-center whitespace-nowrap text-sm", d.today ? "font-bold" : "text-muted-foreground")}>{d.today ? "Today" : d.label}</span>
            <div className={cn("relative border-b", days.length > 10 ? "h-7" : "h-14")}>
              {hours.map((h) => (
                <span key={h} aria-hidden className="absolute inset-y-0 w-px bg-border" style={{ left: place(h) }} />
              ))}
              {d.jobs.map(({ job, left, width }) => (
                // At least 4 px wide, or short jobs would vanish; the hit area is the whole row
                <span
                  key={job.id}
                  onMouseEnter={() => setHover({ job, left, day: d.key })}
                  className={cn("absolute inset-y-1 rounded-[2px] ring-1 ring-card", FILL[outcomeOf(job)])}
                  style={{ left: `${left}%`, width: `max(4px, ${width}%)` }}
                />
              ))}
              {hover?.day === d.key && (
                <div role="tooltip" className="pointer-events-none absolute bottom-full z-10 mb-1 w-max max-w-64 rounded-md border bg-popover px-3 py-2 text-sm shadow-lg" style={hover.left > 60 ? { right: `${100 - hover.left}%` } : { left: `${hover.left}%` }}>
                  <p className="font-bold">{hover.job.trajectoryName ?? `Job ${hover.job.id}`}</p>
                  <p className="text-muted-foreground">
                    {OUTCOMES[outcomeOf(hover.job)].text}, {at(hover.job.startDate)} to {at(hover.job.endDate)} ({formatDuration(jobSeconds(hover.job))})
                  </p>
                </div>
              )}
            </div>
            <span className="flex items-center justify-end text-lg font-bold tabular-nums">{d.jobs.length || <span className="font-normal text-muted-foreground">0</span>}</span>
          </div>
        ))}
        <span />
        <div className="relative mt-1 h-5 text-xs text-muted-foreground">
          {hours.map((h, i) => (
            <span key={h} className={cn("absolute tabular-nums", i === 0 ? "" : i === hours.length - 1 ? "-translate-x-full" : "-translate-x-1/2")} style={{ left: place(h) }}>
              {String(h % 24).padStart(2, "0")}:00
            </span>
          ))}
        </div>
        <span className="mt-1 text-right text-xs text-muted-foreground">jobs</span>
      </div>
    </div>
  );
}
