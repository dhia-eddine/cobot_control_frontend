"use client";
import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import axios from "axios";

// Import types
import { Cobot, Trajectory, KpiSummary } from "./types";

// Import components
import Control from "./Control";
import KpiMonitoring from "./KpiMonitoring";
import Trajectories from "./Trajectories";
import { API_CONFIG } from "@/configs";

const CobotDetails = () => {
  // Extract cobotReference from URL parameters
  const params = useParams();
  const cobotReference = params.reference as string;

  const [cobot, setCobot] = useState<Cobot | null>(null);
  const [kpiSummary, setKpiSummary] = useState<KpiSummary | null>(null);
  const [trajectories, setTrajectories] = useState<Trajectory[]>([]);
  const [activeTab, setActiveTab] = useState<string>("control");
  const [status, setStatus] = useState<string>("Running");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isGeneratingKpis, setIsGeneratingKpis] = useState<boolean>(false);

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

      // Close WebSocket connection
      if (websocket) {
        websocket.close();
      }
    } catch (err) {
      console.error("Error stopping real-time updates:", err);
    }
  };

  let websocket: WebSocket | null = null;

  const setupWebSocketConnection = () => {
    // This is a placeholder for actual WebSocket implementation
    // In a real application, you would connect to your WebSocket server

    // Mock WebSocket implementation for demonstration
    const mockWebsocketInterval = setInterval(() => {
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

    // Store the interval ID to clear it later
    // @ts-ignore - This is just a mock implementation
    websocket = {
      close: () => clearInterval(mockWebsocketInterval),
    };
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
      <div className="flex justify-center items-center h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-teal-500"></div>
      </div>
    );
  }

  if (error && !cobot) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <div
          className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative"
          role="alert"
        >
          <span className="block sm:inline">{error}</span>
        </div>
        <div className="mt-4">
          <Link
            href="/cobots"
            className="text-teal-500 hover:text-teal-700 transition-colors"
          >
            Back to Cobots
          </Link>
        </div>
      </div>
    );
  }

  return (
    <main className="container mx-auto px-4 py-8 max-w-7xl">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-8 px-4 sm:px-6 md:px-8">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-800">
          {cobotReference} Control
        </h1>
        <Link
          href="/cobots"
          className="bg-gray-500 hover:bg-gray-600 text-white px-4 py-2 rounded-lg text-sm sm:text-base transition-colors text-center"
        >
          Back to Cobots
        </Link>
      </div>

      {error && (
        <div
          className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative mb-4"
          role="alert"
        >
          <span className="block sm:inline">{error}</span>
          <button
            className="absolute top-0 bottom-0 right-0 px-4 py-3"
            onClick={() => setError(null)}
          >
            <span className="sr-only">Dismiss</span>
            <svg
              className="h-6 w-6 text-red-500"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>
      )}

      <div className="mb-6">
        <div className="flex space-x-4 border-b border-gray-200">
          <button
            onClick={() => setActiveTab("control")}
            className={`px-4 py-2 ${
              activeTab === "control"
                ? "border-b-2 border-teal-500 text-teal-500"
                : "text-gray-600 hover:text-teal-500"
            }`}
          >
            Control
          </button>
          <button
            onClick={() => setActiveTab("kpi")}
            className={`px-4 py-2 ${
              activeTab === "kpi"
                ? "border-b-2 border-teal-500 text-teal-500"
                : "text-gray-600 hover:text-teal-500"
            }`}
          >
            KPI Monitoring
          </button>
          <button
            onClick={() => setActiveTab("trajectories")}
            className={`px-4 py-2 ${
              activeTab === "trajectories"
                ? "border-b-2 border-teal-500 text-teal-500"
                : "text-gray-600 hover:text-teal-500"
            }`}
          >
            Trajectories
          </button>
        </div>
      </div>

      {activeTab === "control" && (
        <Control
          cobotReference={cobotReference}
          trajectories={trajectories}
          cobot={cobot}
          kpiSummary={kpiSummary}
          isGeneratingKpis={isGeneratingKpis}
          status={status}
          setStatus={setStatus}
          startRealTimeUpdates={startRealTimeUpdates}
          stopRealTimeUpdates={stopRealTimeUpdates}
        />
      )}

      {activeTab === "kpi" && (
        <KpiMonitoring
          cobotReference={cobotReference}
          kpiSummary={kpiSummary}
          isGeneratingKpis={isGeneratingKpis}
          startRealTimeUpdates={startRealTimeUpdates}
          stopRealTimeUpdates={stopRealTimeUpdates}
          //fetchKpisum={fetchKpisum} // Added the missing prop here
        />
      )}

      {activeTab === "trajectories" && (
        <Trajectories
          cobotReference={cobotReference}
          trajectories={trajectories}
          handleSelectTask={handleSelectTask}
          onDeleteTrajectory={handleDeleteTrajectory}
        />
      )}
    </main>
  );
};

export default CobotDetails;
