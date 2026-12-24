"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import api, { errorMessage, errorStatus } from "@/app/services/api";
import { Button } from "@/components/ui/button";
import { WallMessage } from "@/components/feedback/WallMessage";
import TrajectoryEditor from "@/components/trajectory/TrajectoryEditor";
import type { Trajectory } from "../../../types";
import { readTrajectory } from "@/lib/trajectory/read";

export default function EditTrajectory() {
  const { reference, id } = useParams<{ reference: string; id: string }>();
  const [trajectory, setTrajectory] = useState<Trajectory | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    api
      .get<Trajectory>(`/cobots/${reference}/trajectories/${id}`, { signal: abort.signal })
      .then((r) => setTrajectory(readTrajectory(r.data)))
      .catch((err) => {
        if (axios.isCancel(err)) return;
        setError(errorStatus(err) === 404 ? "This trajectory no longer exists." : errorMessage(err, "Could not load the trajectory. Try again."));
      });
    return () => abort.abort();
  }, [reference, id]);

  if (error) {
    return (
      <WallMessage
        word="Not found"
        actions={
          <Button asChild size="lg">
            <Link href={`/cobots/${reference}?tab=trajectories`}>Back to the trajectories</Link>
          </Button>
        }
      >
        {error}
      </WallMessage>
    );
  }
  if (!trajectory) return <WallMessage word="Loading" busy />;
  return <TrajectoryEditor key={trajectory.id} initial={trajectory} />;
}
