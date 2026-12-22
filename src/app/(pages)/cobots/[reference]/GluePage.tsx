"use client";
import { useMemo, useState } from "react";
import { Droplets, Eye, History, Loader2, PaintBucket, Pencil, Plus, Trash2, TriangleAlert } from "lucide-react";
import GlueDialog, { saveError } from "@/components/glue/GlueDialog";
import GlueHistory from "@/components/glue/GlueHistory";
import GlueView from "@/components/glue/GlueView";
import TankView, { TankBadge } from "@/components/glue/TankView";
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { tankState, type Glue } from "@/hooks/useGlue";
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
          <Skeleton key={i} className="h-64 rounded-xl" />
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
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-semibold tracking-tight">Glues</h2>
          <p className="text-sm text-muted-foreground">Levels go down when each paint job ends.</p>
        </div>
        <Button onClick={() => setOpen({ what: "create" })}>
          <Plus /> New glue
        </Button>
      </div>

      {failed && <ErrorAlert message="The glue levels could not be refreshed. These may be out of date." />}
      {alerts.length > 0 && (
        <Alert className="border-warning/50 bg-warning/10 [&>svg]:text-warning-foreground">
          <TriangleAlert />
          <AlertTitle>Time to refill</AlertTitle>
          <AlertDescription>{alerts.map((t) => `${t.name} has ${formatVolume(t.remaining)} left`).join(" · ")}</AlertDescription>
        </Alert>
      )}
      {data.unrecorded > 0 && (
        <Alert>
          <Droplets />
          <AlertTitle>{formatVolume(data.unrecorded)} of glue is not taken off any tank</AlertTitle>
          <AlertDescription>
            Some jobs did not report their glue colour. Restart the robot bridge (rtde_test.py), then edit the glue you used and
            correct its level.
          </AlertDescription>
        </Alert>
      )}

      {data.tanks.length === 0 ? (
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
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.tanks.map((t) => {
            const job = jobs.get(t.color)?.[0];
            return (
              <Card key={t.color} className="flex gap-5 p-5 transition-shadow hover:shadow-md">
                <TankView color={t.color} level={t.remaining / t.capacity} className="h-56 w-24 shrink-0" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                    <h3 className="min-w-0 break-words font-semibold">{t.name}</h3>
                    <TankBadge state={tankState(t)} />
                  </div>
                  <div className="mt-2 text-3xl font-semibold tracking-tight">{formatVolume(t.remaining)}</div>
                  <p className="text-sm text-muted-foreground">
                    left of {formatVolume(t.capacity)} · {Math.round((t.remaining / t.capacity) * 100)}%
                  </p>
                  {job && job.litres > 0 && (
                    <p className="mt-2 line-clamp-2 text-xs text-muted-foreground" title={job.trajectory.name}>
                      Enough for {Math.floor(t.remaining / job.litres)} × {job.trajectory.name}
                    </p>
                  )}
                  <div className="mt-auto space-y-2 pt-3">
                    <Button size="sm" className="w-full" onClick={() => setOpen({ what: "refill", color: t.color })} aria-label={`Refill ${t.name}`}>
                      <PaintBucket /> Refill
                    </Button>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" className="flex-1" onClick={() => setOpen({ what: "view", color: t.color })} aria-label={`View ${t.name}`}>
                        <Eye /> View
                      </Button>
                      <Button size="icon-sm" variant="outline" onClick={() => setOpen({ what: "edit", color: t.color })} aria-label={`Edit ${t.name}`} title="Edit">
                        <Pencil />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="outline"
                        className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => {
                          setDeleteError(null);
                          setOpen({ what: "delete", color: t.color });
                        }}
                        aria-label={`Delete ${t.name}`}
                        title="Delete"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Refill history</CardTitle>
          <CardDescription>The last 50 refills and level corrections, deleted glues included.</CardDescription>
        </CardHeader>
        <CardContent>
          {data.history.length === 0 ? (
            <EmptyState icon={<History />} title="No refills yet" description="Press Refill on a glue to record what you put in its tank." />
          ) : (
            <GlueHistory events={data.history} names={data.names} />
          )}
        </CardContent>
      </Card>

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
