"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import api, { errorMessage } from "@/app/services/api";
import { ErrorAlert } from "@/components/feedback/states";
import { Page } from "@/components/page-header";
import RobotForm from "@/components/robot/RobotForm";
import { useRobots } from "@/components/shell/RobotsProvider";
import type { Cobot } from "../types";
import { Skeleton } from "@/components/ui/skeleton";

export default function RobotSettings() {
  const reference = useParams<{ reference: string }>().reference; // still URL-encoded
  const url = `/cobots/${reference}`;
  const { reload } = useRobots();
  const [robot, setRobot] = useState<Cobot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<Cobot>(url)
      .then(({ data }) => setRobot(data))
      .catch((err) => setError(errorMessage(err, "Could not load this robot.")));
  }, [url]);

  return (
    <Page narrow title={`${decodeURIComponent(reference)} settings`} description="The bridge connects to a new address within a few seconds.">
      {error && <ErrorAlert message={error} />}
      {!error && !robot && <Skeleton className="h-56" />}
      {robot && (
        <RobotForm
          robot={robot}
          action="Save"
          backHref={url}
          onSave={async ({ ipAddress, toolLength }) => {
            await api.patch(url, { ipAddress, toolLength });
            reload();
            return url;
          }}
        />
      )}
    </Page>
  );
}
