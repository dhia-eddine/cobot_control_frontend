"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Loader2, Pencil, Plus, Route, Search, Trash2, TriangleAlert } from "lucide-react";
import api, { errorMessage } from "@/app/services/api";
import { EmptyState, ErrorAlert } from "@/components/feedback/states";
import { PathThumb } from "@/components/trajectory/PathThumb";
import TrajectoryPreview from "@/components/trajectory/TrajectoryPreview";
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
import { Choice } from "@/components/ui/choice";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useIsWide } from "@/hooks/use-media";
import { formatDuration } from "@/lib/kpi";
import { partLabel } from "@/lib/paint/parts";
import { pathSeconds } from "@/lib/trajectory/timing";
import { cn } from "@/lib/utils";
import type { Cobot, Trajectory } from "./types";
import { pathProblem } from "./useRun";

interface Props {
  cobot: Cobot;
  trajectories: Trajectory[];
  /** The one on the desk. */
  loadedId: number | null;
  /** False while a job is running: the next one cannot be chosen yet. */
  canLoad: boolean;
  /** Puts it on the desk; the arm does not move yet. */
  onLoad: (id: number) => void;
  onDeleted: (id: number) => void;
}

const KINDS = [
  { id: "all", label: "All", is: () => true },
  { id: "paint", label: "Paint", is: (t: Trajectory) => !!t.paint },
  { id: "move", label: "Movement", is: (t: Trajectory) => !t.paint },
] as const;

/** Every saved path as a picture of itself, and next to them the one that was picked, played by the arm. */
export default function Trajectories({ cobot, trajectories, loadedId, canLoad, onLoad, onDeleted }: Props) {
  const wide = useIsWide();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<(typeof KINDS)[number]["id"]>("all");
  const [pickedId, setPickedId] = useState<number | null>(null);
  const [pending, setPending] = useState<Trajectory | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const base = `/cobots/${encodeURIComponent(cobot.reference)}/trajectories`;
  const all = useMemo(
    () => trajectories.map((t) => ({ t, seconds: pathSeconds(t.configuration), problem: pathProblem(t, cobot) })),
    [trajectories, cobot]
  );
  const shown = all.filter(({ t }) => KINDS.find((k) => k.id === kind)!.is(t) && t.name.toLowerCase().includes(query.trim().toLowerCase()));
  // On a small screen nothing is picked until somebody does
  const picked = all.find(({ t }) => t.id === pickedId) ?? (wide ? all.find(({ t }) => t.id === loadedId) ?? all[0] : undefined);

  const remove = async (e: React.MouseEvent) => {
    e.preventDefault(); // stays open until the server has answered
    if (!pending) return;
    setDeleting(true);
    setError(null);
    try {
      await api.delete(`${base}/${pending.id}`);
      onDeleted(pending.id);
    } catch (err) {
      setError(errorMessage(err, "Could not delete the trajectory. Try again."));
    } finally {
      setDeleting(false);
      setPending(null);
    }
  };

  const add = (
    <Button asChild size="lg">
      <Link href={`${base}/create`}>
        <Plus /> New trajectory
      </Link>
    </Button>
  );

  if (!trajectories.length) {
    return (
      <div className="p-6">
        <EmptyState icon={<Route />} title="No trajectories yet" description="Draw a path for the tool, or plan a paint job on a part. Then load it and hold Start." action={add} />
      </div>
    );
  }

  const preview = picked && (
    <TrajectoryPreview
      key={picked.t.id}
      trajectory={picked.t}
      problem={picked.problem}
      className={wide ? "h-full" : "h-[86dvh]"}
      actions={
        <>
          <Button variant="ghost" size="icon" className="h-12 w-12 text-room-ink hover:bg-room-ink/10 hover:text-room-ink" onClick={() => setPending(picked.t)} aria-label={`Delete ${picked.t.name}`} title="Delete">
            <Trash2 />
          </Button>
          <Button asChild variant="outline" size="lg" className="text-foreground">
            <Link href={`${base}/${picked.t.id}/edit`}>
              <Pencil /> Edit
            </Link>
          </Button>
          <Button size="lg" onClick={() => onLoad(picked.t.id)} disabled={!canLoad} title={canLoad ? "Put it on the desk. The arm does not move yet" : "A job is running"}>
            {picked.t.id !== loadedId ? "Load" : canLoad ? "Loaded, go to Run" : "Loaded"}
          </Button>
        </>
      }
    />
  );

  return (
    <div className="lg:grid lg:h-full lg:grid-cols-[minmax(24rem,5fr)_7fr]">
      <div className="p-4 sm:p-6 lg:overflow-y-auto">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <div className="relative min-w-44 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a trajectory" aria-label="Find a trajectory" className="h-12 pl-9 text-base" />
          </div>
          {add}
        </div>
        <Choice label="Kind" value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k.id, label: <>{k.label} <span className="tabular-nums">{trajectories.filter(k.is).length}</span></> }))} className="mb-4" />
        {error && <ErrorAlert message={error} onDismiss={() => setError(null)} className="mb-5" />}
        {shown.length === 0 && <p className="py-16 text-center text-muted-foreground">{query.trim() ? `No trajectory is called “${query.trim()}”.` : "None of this kind yet."}</p>}
        <ul className="grid gap-3 sm:grid-cols-2">
          {shown.map(({ t, seconds, problem }) => {
            const on = wide && t.id === picked?.t.id;
            return (
              <li key={t.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPickedId(t.id)}
                  className={cn("group flex size-full flex-col rounded-[4px] bg-card text-left outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background", on ? "shadow-[0_0_0_3px_hsl(var(--foreground))]" : "hover:shadow-[0_0_0_2px_hsl(var(--foreground)/0.35)]")}
                >
                  <PathThumb trajectory={t} className="block w-full transition-transform duration-300 motion-safe:group-hover:scale-[1.05]" />
                  <span className="block w-full px-4 pb-4">
                    <span className="block break-words font-bold leading-snug">{t.name}</span>
                    <span className="mt-0.5 flex items-center gap-2 text-sm text-muted-foreground">
                      {t.paint && <span className="size-3 shrink-0 rounded-full ring-1 ring-inset ring-foreground/25" style={{ background: t.paint.gun.color }} />}
                      <span className="min-w-0 truncate tabular-nums">{t.paint ? `${partLabel(t.paint.part.kind)}, ` : ""}{formatDuration(seconds)}</span>
                      {t.id === loadedId && <span className="ml-auto shrink-0 font-bold text-foreground">Loaded</span>}
                    </span>
                    {problem && (
                      <span className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-warning-strong">
                        <TriangleAlert className="size-4 shrink-0" /> Cannot run
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {wide ? (
        preview
      ) : (
        <Dialog open={!!picked} onOpenChange={(o) => !o && setPickedId(null)}>
          <DialogContent className="block max-w-3xl overflow-hidden p-0">
            <DialogTitle className="sr-only">{picked?.t.name}</DialogTitle>
            <DialogDescription className="sr-only">The arm as it would do this job. The robot does not move.</DialogDescription>
            {preview}
          </DialogContent>
        </Dialog>
      )}

      <AlertDialog open={pending !== null} onOpenChange={(o) => !o && !deleting && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{pending?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>Its {pending?.configuration.length} points are removed for good. Jobs that already ran stay in the figures.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Keep it</AlertDialogCancel>
            <AlertDialogAction className={buttonVariants({ variant: "destructive" })} onClick={remove} disabled={deleting}>
              {deleting && <Loader2 className="animate-spin" />} Delete trajectory
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
