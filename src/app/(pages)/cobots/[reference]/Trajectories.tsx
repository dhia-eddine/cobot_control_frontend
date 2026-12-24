"use client";
import Link from "next/link";
import { Eye, Loader2, Pencil, Play, Plus, Route, SprayCan, Trash2 } from "lucide-react";
import { useState } from "react";
import api, { errorMessage } from "@/app/services/api";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { partLabel } from "@/lib/paint/parts";
import TrajectoryDialog from "@/components/trajectory/TrajectoryDialog";
import type { Trajectory } from "./types";
import { EmptyState, ErrorAlert } from "@/components/feedback/states";

interface TrajectoriesProps {
  cobotReference: string;
  trajectories: Trajectory[];
  /** False while a job is running: the next one cannot be chosen yet. */
  canRun: boolean;
  /** Opens the Control tab with this trajectory chosen; the arm does not move yet. */
  onRun: (id: number) => void;
  onDeleted: (id: number) => void;
}

const formatDate = (d?: string | Date | null) =>
  d
    ? new Date(d).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";

const Trajectories = ({
  cobotReference,
  trajectories,
  canRun,
  onRun,
  onDeleted,
}: TrajectoriesProps) => {
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [pending, setPending] = useState<Trajectory | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDeleteTrajectory = async (id: number) => {
    setDeletingId(id);
    setDeleteError(null);
    try {
      await api.delete(`/cobots/${cobotReference}/trajectories/${id}`);
      onDeleted(id);
    } catch (err) {
      setDeleteError(errorMessage(err, "Failed to delete trajectory. Please try again."));
      console.error("Error deleting trajectory:", err);
    } finally {
      setDeletingId(null);
      setPending(null);
    }
  };

  const [viewing, setViewing] = useState<Trajectory | null>(null);
  const editHref = (id: number) => `/cobots/${cobotReference}/trajectories/${id}/edit`;
  const createHref = `/cobots/${cobotReference}/trajectories/create`;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div className="space-y-1">
          <CardTitle>Trajectories</CardTitle>
          <CardDescription>
            Saved waypoint sequences this cobot can execute.
          </CardDescription>
        </div>
        <Button asChild size="sm">
          <Link href={createHref}>
            <Plus /> New trajectory
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        {deleteError && (
          <ErrorAlert
            message={deleteError}
            onDismiss={() => setDeleteError(null)}
            className="mb-4"
          />
        )}
        {trajectories.length > 0 ? (
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Name</TableHead>
                  <TableHead>Waypoints</TableHead>
                  <TableHead className="hidden md:table-cell">
                    Last updated
                  </TableHead>
                  <TableHead className="w-32 pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {trajectories.map((trajectory) => (
                  <TableRow key={trajectory.id}>
                    <TableCell className="pl-4 font-medium">
                      <span className="flex items-center gap-2">
                        <Route className="size-4 text-muted-foreground" />
                        <button
                          type="button"
                          onClick={() => setViewing(trajectory)}
                          className="text-left underline-offset-4 hover:underline"
                        >
                          {trajectory.name}
                        </button>
                        {trajectory.paint && (
                          <Badge variant="secondary">
                            <SprayCan className="size-3" /> {partLabel(trajectory.paint.part.kind)}
                          </Badge>
                        )}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="tabular-nums">
                        {trajectory.configuration?.length ?? 0} points
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">
                      {formatDate(trajectory.updatedAt)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap pr-4 text-right">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="text-success hover:bg-success/10 hover:text-success"
                        onClick={() => onRun(trajectory.id)}
                        disabled={!canRun}
                        aria-label={`Run ${trajectory.name}`}
                        title="Run: opens it in the Control tab"
                      >
                        <Play />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="text-muted-foreground"
                        onClick={() => setViewing(trajectory)}
                        aria-label={`View ${trajectory.name}`}
                        title="View in 3D"
                      >
                        <Eye />
                      </Button>
                      <Button asChild variant="ghost" size="icon-sm" className="text-muted-foreground">
                        <Link href={editHref(trajectory.id)} aria-label={`Edit ${trajectory.name}`} title="Edit">
                          <Pencil />
                        </Link>
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => setPending(trajectory)}
                        disabled={deletingId === trajectory.id}
                        aria-label={`Delete ${trajectory.name}`}
                        title="Delete"
                      >
                        {deletingId === trajectory.id ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <Trash2 />
                        )}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <EmptyState
            icon={<Route />}
            title="No trajectories yet"
            description="Create a trajectory from waypoints or a pattern, then run it from the Control tab."
            action={
              <Button asChild>
                <Link href={createHref}>
                  <Plus /> Create trajectory
                </Link>
              </Button>
            }
          />
        )}
      </CardContent>

      {viewing && (
        <TrajectoryDialog trajectory={viewing} editHref={editHref(viewing.id)} onClose={() => setViewing(null)} />
      )}

      <AlertDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{pending?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              The trajectory and its {pending?.configuration?.length ?? 0}{" "}
              waypoints will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              onClick={() => pending && handleDeleteTrajectory(pending.id)}
            >
              Delete trajectory
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};

export default Trajectories;
