"use client";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Droplets, Gauge, Network, Route, Sliders, Square } from "lucide-react";
import cobotImg from "@/lib/images/cobot_img.png";
import api, { errorMessage, errorStatus } from "@/app/services/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ErrorAlert } from "@/components/feedback/states";
import { describe } from "@/lib/robot-state";
import { RobotBadge, StatusBadge } from "@/components/robot/RobotBadge";
import { useCobotSocket } from "@/hooks/useCobotSocket";
import { tankState, useGlue } from "@/hooks/useGlue";
import Control from "./Control";
import GluePage from "./GluePage";
import KpiMonitoring from "./KpiMonitoring";
import Trajectories from "./Trajectories";
import type { Cobot, KpiSummary, Trajectory } from "./types";

const TABS = ["control", "kpi", "trajectories", "glue"] as const;
type Tab = (typeof TABS)[number];

export default function CobotDetails() {
  const cobotReference = useParams<{ reference: string }>().reference; // still URL-encoded: goes into addresses as it is
  const displayRef = decodeURIComponent(cobotReference);
  const url = `/cobots/${cobotReference}`;

  const [cobot, setCobot] = useState<Cobot | null>(null);
  const [kpiSummary, setKpiSummary] = useState<KpiSummary | null>(null);
  const [trajectories, setTrajectories] = useState<Trajectory[]>([]);
  const [tab, setTab] = useState<Tab>("control");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const glue = useGlue(cobotReference);
  const glueAlerts = glue.data?.tanks.filter((t) => ["low", "empty"].includes(tankState(t))).length ?? 0;
  const reloadGlue = glue.reload;

  const loadSummary = useCallback(async () => {
    try {
      setKpiSummary((await api.get<KpiSummary>(`${url}/kpis/summary`)).data);
    } catch (err) {
      console.error("Error fetching KPI summary:", err); // the page works without it
    }
  }, [url]);

  // Kept here and not in the Control tab: a job keeps its connection, and its Stop button, on every tab
  const robot = useCobotSocket(displayRef, () => {
    loadSummary();
    reloadGlue();
  });

  // Deep links such as /cobots/UR-10?tab=kpi
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("tab");
    if (TABS.includes(wanted as Tab)) setTab(wanted as Tab);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [c, t] = await Promise.all([api.get<Cobot>(url), api.get<Trajectory[]>(`${url}/trajectories`)]);
        if (cancelled) return;
        setCobot(c.data);
        setTrajectories(t.data);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        console.error("Error fetching cobot details:", err);
        setError(errorStatus(err) === 404 ? "This cobot no longer exists." : errorMessage(err, "Could not load this cobot."));
      }
    })();
    loadSummary();
    return () => {
      cancelled = true;
    };
  }, [url, loadSummary]);

  if (!cobot && error) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <ErrorAlert message={error} />
        <Button asChild variant="outline">
          <Link href="/cobots">
            <ArrowLeft /> Back to cobots
          </Link>
        </Button>
      </div>
    );
  }

  if (!cobot) {
    return (
      <div className="mx-auto max-w-7xl space-y-6" aria-busy="true" aria-label="Loading cobot">
        <div className="flex items-center gap-4">
          <Skeleton className="size-16 rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        <Skeleton className="h-9 w-80" />
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-64 md:col-span-2" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  const active = robot.status !== "stopped";

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex size-16 shrink-0 items-center justify-center rounded-xl border bg-background shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cobotImg.src} alt="" className="size-12 object-contain" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-2xl font-semibold tracking-tight">{displayRef}</h1>
              {describe(robot.condition).tone === "danger" ? <RobotBadge connected condition={robot.condition} /> : <StatusBadge online={!!robot.condition} status={robot.status} />}
            </div>
            <p className="flex items-center gap-1.5 font-mono text-sm text-muted-foreground">
              <Network className="size-3.5" />
              {cobot.ipAddress}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {active && tab !== "control" && (
            <Button variant="destructive" size="sm" onClick={() => robot.send("stop")}>
              <Square /> Stop the robot
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <Link href="/cobots">
              <ArrowLeft /> All cobots
            </Link>
          </Button>
        </div>
      </div>

      {robot.error && tab !== "control" && <ErrorAlert message={robot.error} onDismiss={() => robot.setError(null)} className="mb-4" />}

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList className="h-10 max-w-full justify-start overflow-x-auto [scrollbar-width:none]">
          <TabsTrigger value="control" className="px-4">
            <Sliders /> Control
          </TabsTrigger>
          <TabsTrigger value="kpi" className="px-4">
            <Gauge /> KPI monitoring
          </TabsTrigger>
          <TabsTrigger value="trajectories" className="px-4">
            <Route /> Trajectories
            <span className="ml-1 rounded-full bg-muted-foreground/15 px-1.5 text-[11px] tabular-nums">{trajectories.length}</span>
          </TabsTrigger>
          <TabsTrigger value="glue" className="px-4">
            <Droplets /> Glue
            {glueAlerts > 0 && (
              <span className="ml-1 rounded-full bg-warning px-1.5 text-[11px] text-warning-foreground tabular-nums" title={`${glueAlerts} to refill`}>
                {glueAlerts}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="control" className="mt-6">
          <Control
            cobotReference={cobotReference}
            cobot={cobot}
            robot={robot}
            trajectories={trajectories}
            selectedId={selectedId}
            onSelect={setSelectedId}
            kpiSummary={kpiSummary}
            tanks={glue.data?.tanks}
            onOpenGlue={() => setTab("glue")}
          />
        </TabsContent>

        <TabsContent value="kpi" className="mt-6">
          <KpiMonitoring cobotReference={cobotReference} glue={glue} onOpenGlue={() => setTab("glue")} />
        </TabsContent>

        <TabsContent value="trajectories" className="mt-6">
          <Trajectories
            cobotReference={cobotReference}
            trajectories={trajectories}
            canRun={!active}
            onRun={(id) => {
              setSelectedId(id);
              setTab("control");
            }}
            onDeleted={(id) => {
              setTrajectories((all) => all.filter((t) => t.id !== id));
              setSelectedId((s) => (s === id ? null : s));
            }}
          />
        </TabsContent>

        <TabsContent value="glue" className="mt-6">
          <GluePage glue={glue} trajectories={trajectories} cobotReference={cobotReference} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
