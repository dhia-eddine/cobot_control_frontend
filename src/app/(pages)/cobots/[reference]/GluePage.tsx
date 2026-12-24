"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Droplets, Eye, History, Loader2, MoreHorizontal, Pencil, Plus, Trash2, TriangleAlert } from "lucide-react";
import GlueDialog, { saveError } from "@/components/glue/GlueDialog";
import GlueHistory from "@/components/glue/GlueHistory";
import GlueView from "@/components/glue/GlueView";
import { Liquid } from "@/components/glue/Liquid";
import { TankBadge } from "@/components/glue/TankView";
import { EmptyState, ErrorAlert } from "@/components/feedback/states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { tankState, type Glue, type GlueTank } from "@/hooks/useGlue";
import { inkOn } from "@/lib/paint/colors";
import { formatVolume } from "@/lib/paint/deposit";
import { glueNeeded } from "@/lib/paint/plan";
import type { Trajectory } from "./types";

type Open = { what: "create" } | { what: "view" | "edit" | "refill" | "delete"; color: string };

export default function GluePage({ glue, trajectories, cobotReference }: { glue: Glue; trajectories: Trajectory[]; cobotReference: string }) {
  const { data, failed } = glue;
  const [open, setOpen] = useState<Open | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Saved paint jobs by glue colour, the one that needs most first
  const jobs = useMemo(() => {
    const m = new Map<string, { trajectory: Trajectory; litres: number }[]>();
    for (const t of trajectories) {
      if (!t.paint) continue;
      const color = t.paint.gun.color.toLowerCase();
      m.set(color, [...(m.get(color) ?? []), { trajectory: t, litres: glueNeeded(t.configuration, t.paint) }]);
    }
    for (const list of m.values()) list.sort((a, b) => b.litres - a.litres);
    return m;
  }, [trajectories]);

  if (!data) {
    if (failed) return <ErrorAlert message="Could not load the glues. Check that the backend is running." />;
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading glues">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-96 rounded-[4px]" />
        ))}
      </div>
    );
  }

  const alerts = data.tanks.filter((t) => ["low", "empty"].includes(tankState(t)));
  const close = () => setOpen(null);
  const tank = open && open.what !== "create" ? data.tanks.find((t) => t.color === open.color) : undefined;
  const usedBy = tank ? jobs.get(tank.color) ?? [] : [];

  const remove = async (e: React.MouseEvent) => {
    e.preventDefault(); // stays open until the server has answered
    if (!tank) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await glue.remove(tank.color);
      close();
    } catch (err) {
      setDeleteError(saveError(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="lg:flex lg:min-h-full lg:flex-col">
      {(failed || alerts.length > 0) && (
        <div className="space-y-3 px-4 pt-4 sm:px-6">
          {failed && <ErrorAlert message="The glue levels could not be refreshed. These may be out of date." />}
          {alerts.length > 0 && (
            <Alert className="border-warning bg-warning text-warning-foreground [&>svg]:text-warning-foreground">
              <TriangleAlert />
              <AlertTitle className="font-bold">Time to refill</AlertTitle>
              <AlertDescription>{alerts.map((t) => `${t.name} has ${formatVolume(t.remaining)} left`).join(", ")}</AlertDescription>
            </Alert>
          )}
        </div>
      )}

      {data.tanks.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<Droplets />}
            title="No glues yet"
            description="Create a glue to choose its colour and keep track of how much is left."
            action={
              <Button onClick={() => setOpen({ what: "create" })}>
                <Plus /> New glue
              </Button>
            }
          />
        </div>
      ) : (
        // One tank beside the other, as high as the page: the levels are the page
        <ul className="grid grid-cols-2 gap-1 p-4 sm:grid-cols-3 sm:p-6 lg:flex lg:min-h-[34rem] lg:flex-1">
          {data.tanks.map((t) => (
            <Tank
              key={t.color}
              tank={t}
              job={jobs.get(t.color)?.[0]}
              onOpen={(what) => {
                setDeleteError(null);
                setOpen({ what, color: t.color });
              }}
            />
          ))}
          <li className="lg:w-28">
            <button type="button" onClick={() => setOpen({ what: "create" })} className="flex h-full min-h-40 w-full flex-col items-center justify-center gap-2 rounded-[4px] border-2 border-dashed border-input px-2 text-center font-bold outline-none hover:border-foreground hover:bg-card focus-visible:ring-2 focus-visible:ring-ring">
              <Plus className="size-7" /> New glue
            </button>
          </li>
        </ul>
      )}

      <section className="px-4 pb-8 sm:px-6">
        <div className="mb-4 flex flex-wrap items-baseline gap-x-6 gap-y-1">
          <h2 className="type-wide text-2xl font-extrabold">Refills</h2>
          <p className="text-muted-foreground">
            The last 50 refills and level corrections. Levels go down when a paint job ends.
            {data.unrecorded > 0 && ` ${formatVolume(data.unrecorded)} from older jobs is not taken off any tank, because they did not record their glue.`}
          </p>
        </div>
        {data.history.length === 0 ? (
          <EmptyState icon={<History />} title="No refills yet" description="Press Refill on a glue to record what you put in its tank." />
        ) : (
          <GlueHistory events={data.history} names={data.names} />
        )}
      </section>

      {open?.what === "create" && <GlueDialog mode="create" glue={glue} onClose={close} />}
      {tank && (open?.what === "edit" || open?.what === "refill") && (
        <GlueDialog key={open.what + tank.color} mode={open.what} tank={tank} glue={glue} onClose={close} />
      )}
      {tank && open?.what === "view" && (
        <GlueView
          tank={tank}
          glue={glue}
          jobs={usedBy}
          cobotReference={cobotReference}
          onEdit={() => setOpen({ what: "edit", color: tank.color })}
          onRefill={() => setOpen({ what: "refill", color: tank.color })}
          onClose={close}
        />
      )}
      <AlertDialog open={!!tank && open?.what === "delete"} onOpenChange={(o) => !o && !deleting && close()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{tank?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Its tank is removed{tank && tank.remaining > 0 ? `, with ${formatVolume(tank.remaining)} still in it` : ""}. Past jobs keep their colour in
              the KPIs and reports.
              {usedBy.length > 0 && (
                <span className="mt-2 block font-medium text-foreground">
                  Still used by {usedBy.map((j) => j.trajectory.name).join(", ")}. {usedBy.length === 1 ? "It" : "They"} can still run, but the glue will not
                  be counted.
                </span>
              )}
              {deleteError && <span className="mt-2 block text-destructive">{deleteError}</span>}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction className={buttonVariants({ variant: "destructive" })} onClick={remove} disabled={deleting}>
              {deleting && <Loader2 className="animate-spin" />} Delete glue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** One tank. What is written on it changes its colour where the glue is behind it. */
function Tank({ tank, job, onOpen }: { tank: GlueTank; job?: { trajectory: Trajectory; litres: number }; onOpen: (what: "view" | "edit" | "refill" | "delete") => void }) {
  const state = tankState(tank);
  const level = tank.capacity ? tank.remaining / tank.capacity : 0;
  const runs = job && job.litres > 0 ? Math.floor(tank.remaining / job.litres) : null;
  const [box, setBox] = useState({ h: 0 });
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setBox({ h: e.contentRect.height }));
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);

  const label = (
    <span className="block p-4">
      <span className="block break-words text-lg font-bold leading-snug">{tank.name}</span>
      <span className="type-wide mt-1 block text-[clamp(1.6rem,2.7vw,3rem)] font-extrabold leading-none tabular-nums">{formatVolume(tank.remaining)}</span>
      <span className="mt-1.5 block text-sm font-medium">of {formatVolume(tank.capacity)}</span>
      {runs !== null && (
        <span className="mt-4 block text-sm font-medium leading-snug">
          Enough for <b className="tabular-nums">{runs}</b> × {job!.trajectory.name}
        </span>
      )}
    </span>
  );

  return (
    <li ref={ref} className="group relative flex min-h-80 min-w-0 flex-col justify-between overflow-hidden rounded-[4px] bg-secondary lg:flex-1">
      {[25, 50, 75].map((n) => (
        <span key={n} aria-hidden className="absolute right-0 h-px w-4 bg-foreground/40" style={{ bottom: `${n}%` }} />
      ))}
      <div className="relative">{label}</div>
      <Liquid color={tank.color} level={level}>
        <div aria-hidden className="absolute inset-x-0 bottom-0" style={{ height: box.h, color: inkOn(tank.color) }}>
          {label}
          {[25, 50, 75].map((n) => (
            <span key={n} className="absolute right-0 h-px w-4 bg-current opacity-60" style={{ bottom: `${n}%` }} />
          ))}
        </div>
      </Liquid>
      <button type="button" onClick={() => onOpen("view")} aria-label={`Details of ${tank.name}`} className="absolute inset-0 rounded-[4px] outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring" />
      <div className="relative flex items-center gap-2 p-3">
        <Button className="min-w-0 flex-1 bg-stage px-2 text-white ring-1 ring-white/35 hover:bg-stage/85" onClick={() => onOpen("refill")} aria-label={`Refill ${tank.name}`}>
          Refill
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" className="bg-stage text-white ring-1 ring-white/35 hover:bg-stage/85" aria-label={`More for ${tank.name}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onOpen("view")}>
              <Eye /> Details
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onOpen("edit")}>
              <Pencil /> Edit
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => onOpen("delete")}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {state !== "ok" && (
        <div className="absolute right-3 top-3">
          <TankBadge state={state} />
        </div>
      )}
    </li>
  );
}
