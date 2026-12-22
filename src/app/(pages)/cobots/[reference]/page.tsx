"use client";
import { useState, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import { ArrowLeft, Droplets, Gauge, Network, Route, Sliders } from "lucide-react";
import cobotImg from "@/lib/images/cobot_img.png";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ErrorAlert } from "@/components/feedback/states";

// Import types
import { Cobot, Trajectory, KpiSummary } from "./types";

// Import components
import Control from "./Control";
import KpiMonitoring from "./KpiMonitoring";
import Trajectories from "./Trajectories";
import GluePage from "./GluePage";
import { tankState, useGlue } from "@/hooks/useGlue";
import { API_CONFIG } from "@/configs";

const CobotDetails = () => {
  // Extract cobotReference from URL parameters
  const params = useParams();
  const cobotReference = params.reference as string;

  const [cobot, setCobot] = useState<Cobot | null>(null);
  const [kpiSummary, setKpiSummary] = useState<KpiSummary | null>(null);
  const [trajectories, setTrajectories] = useState<Trajectory[]>([]);
  const [activeTab, setActiveTab] = useState<string>("control");
  const glue = useGlue(cobotReference);
  const glueAlerts = glue.data?.tanks.filter((t) => ["low", "empty"].includes(tankState(t))).length ?? 0;
  const [status, setStatus] = useState<string>("Running");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isGeneratingKpis, setIsGeneratingKpis] = useState<boolean>(false);
  // The simulated KPI feed's timer. A ref (not a local variable) so it survives
  // re-renders and can actually be cleared; before, each start stacked a new timer.
  const kpiFeedRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (kpiFeedRef.current) clearInterval(kpiFeedRef.current);
    };
  }, []);

  // Allow deep links such as /cobots/UR-10?tab=kpi
  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab === "control" || tab === "kpi" || tab === "trajectories" || tab === "glue") {
      setActiveTab(tab);
    }
  }, []);

  useEffect(() => {
    // Guard clause to avoid API calls with undefined cobotReference
    if (!cobotReference) {
      setError("Missing cobot reference");
      setLoading(false);
      return;
    }

    const fetchCobotDetails = async () => {
      try {
        setLoading(true);

        // Fetch cobot details
        const cobotResponse = await axios.get(
          `${API_CONFIG.API_URL}/cobots/${cobotReference}`,
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            },
          }
        );
        setCobot(cobotResponse.data);

        // Fetch KPI summary
        const kpiResponse = await axios.get(
          `${API_CONFIG.API_URL}/cobots/${cobotReference}/kpis/summary`,
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            },
          }
        );
        setKpiSummary(kpiResponse.data);

        // Fetch trajectories
        const trajectoriesResponse = await axios.get(
          `${API_CONFIG.API_URL}/cobots/${cobotReference}/trajectories`,
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            },
          }
        );
        setTrajectories(trajectoriesResponse.data);

        setError(null);
      } catch (err) {
        setError("Failed to fetch cobot details. Please try again later.");
        console.error("Error fetching cobot details:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchCobotDetails();

    // Clean up function to be called on component unmount
    return () => {
      // Stop real-time updates if they're running
      if (isGeneratingKpis) {
        stopRealTimeUpdates();
      }
    };
  }, [cobotReference]);

  // Add the fetchKpisum function that was missing
  const fetchKpisum = async () => {
    try {
      const kpiResponse = await axios.get(
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/kpis/summary`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
      setKpiSummary(kpiResponse.data);
    } catch (err) {
      console.error("Error fetching KPI summary:", err);
      setError("Failed to fetch KPI summary data. Please try again later.");
    }
  };
  //kan a5lat tawa enfas5atha 7ani zayda kan fama solation o5ra el fetchKpisum
  const startRealTimeUpdates = async () => {
    try {
      await axios.get(
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/kpis-summary-real-time`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
      setIsGeneratingKpis(true);

      // Set up WebSocket connection for real-time updates
      setupWebSocketConnection();
    } catch (err) {
      console.error("Error starting real-time updates:", err);
      setError("Failed to start real-time updates. Please try again.");
    }
  };

  const stopRealTimeUpdates = async () => {
    try {
      await axios.get(
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/kpis-summary-real-time/stop`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
      setIsGeneratingKpis(false);

      if (kpiFeedRef.current) {
        clearInterval(kpiFeedRef.current);
        kpiFeedRef.current = null;
      }
    } catch (err) {
      console.error("Error stopping real-time updates:", err);
    }
  };

  const setupWebSocketConnection = () => {
    // This is a placeholder for actual WebSocket implementation
    // In a real application, you would connect to your WebSocket server

    // Mock WebSocket implementation for demonstration
    if (kpiFeedRef.current) return; // already running
    kpiFeedRef.current = setInterval(() => {
      // Mock KPI updates
      setKpiSummary((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          totalProducedPieces:
            prev.totalProducedPieces + (Math.random() > 0.7 ? 1 : 0),
          temperature: 40 + Math.floor(Math.random() * 10),
          uptime: (prev.uptime || 120) + 1,
          status: status,
        };
      });
    }, 2000);
  };

  const handleSelectTask = async (trajectoryId: number, name: string) => {
    try {
      await axios.post(
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/trajectories/${trajectoryId}/execute`,
        {},
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
      setStatus("Running");
      if (!isGeneratingKpis) {
        startRealTimeUpdates();
      }
    } catch (err) {
      setError("Failed to execute trajectory. Please try again.");
      console.error("Error executing trajectory:", err);
    }
  };

  const handleDeleteTrajectory = (id: number) => {
    setTrajectories(trajectories.filter((traj) => traj.id !== id));
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6">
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

  if (error && !cobot) {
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

  const displayRef = decodeURIComponent(cobotReference);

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
              <h1 className="truncate text-2xl font-semibold tracking-tight">
                {displayRef}
              </h1>
              {isGeneratingKpis ? (
                <Badge variant="success">
                  <span className="size-1.5 animate-pulse rounded-full bg-success" />
                  Live
                </Badge>
              ) : (
                <Badge variant="secondary">Idle</Badge>
              )}
            </div>
            {cobot?.ipAddress && (
              <p className="flex items-center gap-1.5 font-mono text-sm text-muted-foreground">
                <Network className="size-3.5" />
                {cobot.ipAddress}
              </p>
            )}
          </div>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/cobots">
            <ArrowLeft /> All cobots
          </Link>
        </Button>
      </div>

      {error && (
        <ErrorAlert
          message={error}
          onDismiss={() => setError(null)}
          className="mb-4"
        />
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="h-10 max-w-full justify-start overflow-x-auto [scrollbar-width:none]">
          <TabsTrigger value="control" className="px-4">
            <Sliders /> Control
          </TabsTrigger>
          <TabsTrigger value="kpi" className="px-4">
            <Gauge /> KPI monitoring
          </TabsTrigger>
          <TabsTrigger value="trajectories" className="px-4">
            <Route /> Trajectories
            <span className="ml-1 rounded-full bg-muted-foreground/15 px-1.5 text-[11px] tabular-nums">
              {trajectories.length}
            </span>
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
            trajectories={trajectories}
            cobot={cobot}
            kpiSummary={kpiSummary}
            isGeneratingKpis={isGeneratingKpis}
            status={status}
            setStatus={setStatus}
            startRealTimeUpdates={startRealTimeUpdates}
            tanks={glue.data?.tanks}
            onOpenGlue={() => setActiveTab("glue")}
            stopRealTimeUpdates={stopRealTimeUpdates}
          />
        </TabsContent>

        <TabsContent value="kpi" className="mt-6">
          <KpiMonitoring
            cobotReference={cobotReference}
            glue={glue}
            onOpenGlue={() => setActiveTab("glue")}
          />
        </TabsContent>

        <TabsContent value="trajectories" className="mt-6">
          <Trajectories
            cobotReference={cobotReference}
            trajectories={trajectories}
            handleSelectTask={handleSelectTask}
            onDeleteTrajectory={handleDeleteTrajectory}
          />
        </TabsContent>

        <TabsContent value="glue" className="mt-6">
          <GluePage glue={glue} trajectories={trajectories} cobotReference={cobotReference} />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default CobotDetails;
