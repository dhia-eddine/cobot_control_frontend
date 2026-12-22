"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import { API_CONFIG } from "@/configs";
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
    axios
      .get<Trajectory>(`${API_CONFIG.API_URL}/cobots/${reference}/trajectories/${id}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` },
        signal: abort.signal,
      })
      .then((r) => setTrajectory(r.data))
      .catch((err) => {
        if (axios.isCancel(err)) return;
        const missing = axios.isAxiosError(err) && err.response?.status === 404;
        setError(missing ? "This trajectory no longer exists." : "Could not load the trajectory. Check that the backend is running and try again.");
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
