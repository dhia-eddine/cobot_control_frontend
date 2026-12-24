"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PaintBucket, Pencil, SprayCan } from "lucide-react";
import type { Trajectory } from "@/app/(pages)/cobots/[reference]/types";
import { ErrorAlert } from "@/components/feedback/states";
import { StackedBars } from "@/components/kpi/charts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { tankState, type Glue, type GlueDetail, type GlueTank } from "@/hooks/useGlue";
import { summarize, type Bucket } from "@/lib/kpi";
import { formatVolume } from "@/lib/paint/deposit";
import GlueHistory, { when } from "./GlueHistory";
import TankView, { TankBadge } from "./TankView";

interface Props {
  tank: GlueTank;
  glue: Glue;
  /** Saved jobs that spray this glue, with what one run needs. */
  jobs: { trajectory: Trajectory; litres: number }[];
  cobotReference: string;
  onEdit: () => void;
  onRefill: () => void;
  onClose: () => void;
}

/** Everything about one glue: its tank, how it is being used, and by which trajectories. */
export default function GlueView({ tank, glue, jobs, cobotReference, onEdit, onRefill, onClose }: Props) {
  const [detail, setDetail] = useState<GlueDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const { detail: load } = glue;

  useEffect(() => {
    let cancelled = false;
    load(tank.color)
      .then((d) => !cancelled && setDetail(d))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
    // A changed level means that a job ended or the tank was refilled
  }, [load, tank.color, tank.remaining]);

  const month = useMemo(() => (detail ? summarize(detail.jobs, "month") : null), [detail]);
  const series = [{ key: "used", name: tank.name, color: tank.color, value: (b: Bucket) => b.glue }];
  const stats: [string, string][] = [
    ["Used since the start", detail ? formatVolume(detail.totalUsed) : "…"],
    ["Parts painted", detail ? String(detail.totalJobs) : "…"],
    ["Last painted", detail ? (detail.lastUsedAt ? when(detail.lastUsedAt) : "Never") : "…"],
    ["Last filled or set", tank.updatedAt ? when(tank.updatedAt) : "Never"],
  ];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader className="pr-8">
          <DialogTitle className="flex items-center gap-3 leading-snug">
            {tank.name} <TankBadge state={tankState(tank)} />
          </DialogTitle>
          <DialogDescription>
            {formatVolume(tank.remaining)} left of {formatVolume(tank.capacity)} · colour {tank.color}
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-w-0 flex-col gap-5 sm:flex-row">
          <TankView color={tank.color} level={tank.remaining / tank.capacity} className="h-40 w-full shrink-0 sm:h-auto sm:w-28" />
          <div className="min-w-0 flex-1 space-y-5">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-[4px] bg-secondary p-5">
              {stats.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="text-sm font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            <section>
              <h3 className="mb-2 text-sm font-medium">Used in the last 30 days, in millilitres</h3>
              <div className="h-40">
                {failed ? (
                  <ErrorAlert message="The details could not be loaded." />
                ) : !month ? (
                  <Skeleton className="h-full" />
                ) : month.now.glue > 0 ? (
                  <StackedBars data={month.buckets} series={series} format={(v) => formatVolume(v / 1000)} />
                ) : (
                  <Empty>No parts were painted with this glue in the last 30 days</Empty>
                )}
              </div>
            </section>
          </div>
        </div>

        <section className="min-w-0">
          <h3 className="mb-2 text-sm font-medium">Trajectories that use it</h3>
          {jobs.length ? (
            <ul className="divide-y rounded-[4px] border">
              {jobs.map(({ trajectory: t, litres }) => (
                <li key={t.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <SprayCan className="size-4 shrink-0 text-muted-foreground" />
                  <Link href={`/cobots/${cobotReference}/trajectories/${t.id}/edit`} className="min-w-0 truncate font-medium underline-offset-4 hover:underline">
                    {t.name}
                  </Link>
                  <span className="ml-auto shrink-0 text-muted-foreground tabular-nums">
                    {formatVolume(litres)} per part{litres > 0 && ` · enough for ${Math.floor(tank.remaining / litres)}`}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No trajectory uses this glue yet</Empty>
          )}
        </section>

        <section className="min-w-0">
          <h3 className="mb-2 text-sm font-medium">Refills</h3>
          {!detail ? !failed && <Skeleton className="h-20" /> : detail.history.length ? <GlueHistory events={detail.history} /> : <Empty>Not filled yet</Empty>}
        </section>

        <DialogFooter>
          <Button variant="outline" onClick={onEdit}>
            <Pencil /> Edit
          </Button>
          <Button onClick={onRefill}>
            <PaintBucket /> Refill
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="flex h-full min-h-14 items-center justify-center rounded-[4px] bg-secondary px-4 text-center text-sm text-muted-foreground">{children}</div>;
}
