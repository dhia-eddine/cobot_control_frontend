"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import api, { errorMessage, errorStatus } from "@/app/services/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorAlert } from "@/components/feedback/states";
import TrajectoryEditor from "@/components/trajectory/TrajectoryEditor";
import type { Trajectory } from "../../../types";

export default function EditTrajectory() {
  const { reference, id } = useParams<{ reference: string; id: string }>();
  const [trajectory, setTrajectory] = useState<Trajectory | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    api
      .get<Trajectory>(`/cobots/${reference}/trajectories/${id}`, { signal: abort.signal })
      .then((r) => setTrajectory(r.data))
      .catch((err) => {
        if (axios.isCancel(err)) return;
        setError(errorStatus(err) === 404 ? "This trajectory no longer exists." : errorMessage(err, "Could not load the trajectory. Try again."));
      });
    return () => abort.abort();
  }, [reference, id]);

  if (error) {
    return (
      <div className="mx-auto max-w-7xl space-y-4">
        <ErrorAlert message={error} />
        <Button asChild variant="outline">
          <Link href={`/cobots/${reference}?tab=trajectories`}>Back to trajectories</Link>
        </Button>
      </div>
    );
  }
  if (!trajectory) {
    return (
      <div className="mx-auto grid max-w-7xl gap-6 xl:grid-cols-5" aria-busy="true" aria-label="Loading trajectory">
        <Skeleton className="h-96 rounded-xl xl:col-span-2" />
        <Skeleton className="h-[600px] rounded-xl xl:col-span-3" />
      </div>
    );
  }
  return <TrajectoryEditor key={trajectory.id} initial={trajectory} />;
}
