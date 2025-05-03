"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import axios from "axios";
import { Play, Pause, Square, List, Plus } from "lucide-react";
import Trajectory3DViewer from "@/components/Trajectory3DViewer";
import { KpiSummary } from "./types";
import { API_CONFIG } from "@/configs";
import { useCobotSocket } from "@/hooks/useCobotSocket";

// Types
interface TrajectoryPoint {
  x: number;
  y: number;
  z: number;
  roll: number;
  pitch: number;
  yaw: number;
}

interface Trajectory {
  id: number;
  name: string;
  configuration: TrajectoryPoint[];
  cobotReference?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

interface Cobot {
  reference: string;
  ipAddress: string;
  userId?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

interface ControlProps {
  cobotReference: string;
  trajectories: Trajectory[];
  cobot: Cobot | null;
  kpiSummary: KpiSummary | null;
  isGeneratingKpis: boolean;
  status: string;
  setStatus: (status: string) => void;
  startRealTimeUpdates: () => void;
  stopRealTimeUpdates: () => void;
}

// Format datetime for display
const formatDateTime = (timestamp: number | null): string => {
  if (!timestamp) return "N/A";
  const date = new Date(timestamp);
  return date.toLocaleString();
};

// Format seconds to hh:mm:ss
const formatDuration = (seconds: number): string => {
  if (!seconds) return "00:00:00";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  return [hours, minutes, secs]
    .map((v) => v.toString().padStart(2, "0"))
    .join(":");
};

const Control = ({
  cobotReference,
  trajectories,
  cobot,
  kpiSummary,
  isGeneratingKpis,
  status: externalStatus,
  setStatus,
  startRealTimeUpdates,
  stopRealTimeUpdates,
}: ControlProps) => {
  const [speed, setSpeed] = useState<number>(60);
  const [selectedTask, setSelectedTask] = useState<string | null>(null);
  const [showTaskDropdown, setShowTaskDropdown] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [robotState, setRobotState] = useState<any>(null);
  const [robotStatus, setRobotStatus] = useState<string>("disconnected");
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [connectionError, setConnectionError] = useState<boolean>(false);
  const [reconnecting, setReconnecting] = useState<boolean>(false);

  // For KPI logging and real-time data
  const [trajectoryStart, setTrajectoryStart] = useState<number | null>(null);
  const [trajectoryEnd, setTrajectoryEnd] = useState<number | null>(null);
  const [trajectoryDuration, setTrajectoryDuration] = useState<number | null>(
    null
  );
  const [executionCount, setExecutionCount] = useState<number>(0);
  const [connectionTime, setConnectionTime] = useState<number | null>(null);
  const [lastSavedKpi, setLastSavedKpi] = useState<any>(null);

  // Process-specific time values with reasonable defaults (in seconds)
  const [glueTime, setGlueTime] = useState<number>(3.5); // 3.5 seconds for glue application
  const [springTime, setSpringTime] = useState<number>(2.0); // 2.0 seconds for spring operation

  // Enhanced Socket.IO hooks with better error handling
  const {
    start,
    stop,
    pause,
    reconnect,
    sendSetpoints,
    socketStatus,
    isConnected: socketConnected,
    socket,
  } = useCobotSocket({
    onState: (state) => {
      setRobotState(state);
      if (connectionError) setConnectionError(false);
    },
    onStatus: (statusData) => {
      setRobotStatus(statusData.status);
      setStatus(statusData.status);

      if (statusData.status === "connected") {
        setIsConnected(true);
        setConnectionError(false);
        setReconnecting(false);
        if (!connectionTime) {
          setConnectionTime(Date.now());
        }
      } else if (statusData.status === "disconnected") {
        setIsConnected(false);
      }
    },
    onError: (err) => {
      const errorMessage = err.message || String(err);
      setError(errorMessage);
      if (
        errorMessage.includes("xhr poll error") ||
        errorMessage.includes("Connection error") ||
        errorMessage.includes("connect_error")
      ) {
        setConnectionError(true);
      }
    },
  });

  // Listen for trajectory_start and trajectory_end for KPI creation
  useEffect(() => {
    if (!socketConnected) return;
    // Try to get socket instance from multiple possible sources
    const s = socket || (window as any)?.__COBOT_SOCKET_INSTANCE;
    if (!s) return;

    const onStart = (data: { start_time: number }) => {
      const startTime = data.start_time * 1000; // Convert to ms
      setTrajectoryStart(startTime);
    };

    const onEnd = async (data: {
      start_time: number;
      end_time: number;
      duration: number;
    }) => {
      try {
        const startTime = data.start_time * 1000 || trajectoryStart;
        const endTime = data.end_time * 1000;
        let duration: number | null = null;
        if (!startTime) return;
        duration = data.duration || (endTime - startTime) / 1000;

        setTrajectoryEnd(endTime);
        setTrajectoryDuration(duration);
        setExecutionCount((prevCount) => prevCount + 1);

        // Generate random values for sprayingTime and quantityGlueUsed
        const sprayingTime = new Date(
          startTime + Math.floor(Math.random() * (endTime - startTime))
        );
        const quantityGlueUsed = parseFloat((Math.random() * 5 + 5).toFixed(2)); // Between 5 and 10

        // Save KPI to database using the standard endpoint
        const response = await axios.post(
          `${API_CONFIG.API_URL}/cobots/${cobotReference}/kpis`,
          {
            startDate: new Date(startTime).toISOString(),
            endDate: new Date(endTime).toISOString(),
            sprayingTime: sprayingTime,
            quantityGlueUsed: quantityGlueUsed,
          },
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            },
          }
        );

        setLastSavedKpi(response.data);
        if (!isGeneratingKpis) {
          startRealTimeUpdates();
        }
      } catch (err: any) {
        setError(
          `Failed to save KPI: ${
            err?.response?.data?.message || err?.message || "Unknown error"
          }`
        );
      }
    };

    s.on("trajectory_start", onStart);
    s.on("trajectory_end", onEnd);

    return () => {
      s.off("trajectory_start", onStart);
      s.off("trajectory_end", onEnd);
    };
  }, [
    cobotReference,
    socketConnected,
    trajectoryStart,
    socket,
    isGeneratingKpis,
    startRealTimeUpdates,
  ]);

  // Sync the UI with socket status
  useEffect(() => {
    if (socketStatus) {
      setRobotStatus(socketStatus);
      if (socketStatus === "connected") setIsConnected(true);
      else if (socketStatus === "disconnected") setIsConnected(false);
    }
    setIsConnected(socketConnected);
  }, [socketStatus, socketConnected]);

  // Calculate uptime in seconds
  const getUptime = (): number => {
    if (!connectionTime) return 0;
    return Math.floor((Date.now() - connectionTime) / 1000);
  };

  const handleStart = async () => {
    setError(null);
    try {
      const startTime = Date.now();
      setTrajectoryStart(startTime);

      start();
      await axios.post(
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/start`,
        { speed },
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
      if (!isGeneratingKpis) {
        startRealTimeUpdates();
      }
    } catch (err: any) {
      setError(`Failed to start cobot: ${err.message || "Unknown error"}`);
    }
  };

  const handleStop = async () => {
    setError(null);
    try {
      stop();
      await axios.post(
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/stop`,
        {},
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
      if (isGeneratingKpis) {
        stopRealTimeUpdates();
      }
    } catch (err: any) {
      setError(`Failed to stop cobot: ${err.message || "Unknown error"}`);
    }
  };

  const handlePause = async () => {
    setError(null);
    try {
      pause();
      await axios.post(
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/pause`,
        {},
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
    } catch (err: any) {
      setError(`Failed to pause cobot: ${err.message || "Unknown error"}`);
    }
  };

  const handleExecuteTrajectory = async (trajectoryId: number) => {
    setError(null);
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
    } catch (err: any) {
      setError(
        `Failed to execute trajectory: ${err.message || "Unknown error"}`
      );
    }
  };

  const handleSelectTask = (trajectoryId: number, name: string) => {
    setSelectedTask(name);
    setShowTaskDropdown(false);

    const trajectory = trajectories.find((t) => t.id === trajectoryId);
    if (trajectory && trajectory.configuration) {
      sendSetpoints(trajectory.configuration);
    } else {
      setError("Selected trajectory has no configuration.");
      return;
    }
    handleExecuteTrajectory(trajectoryId);
  };

  const handleReconnect = () => {
    setReconnecting(true);
    setError(null);
    setTimeout(() => {
      reconnect();
      setTimeout(() => {
        if (!isConnected) {
          setReconnecting(false);
        }
      }, 3000);
    }, 500);
  };

  // Update glue time and spring time
  const handleGlueTimeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseFloat(e.target.value);
    setGlueTime(value);
  };

  const handleSpringTimeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseFloat(e.target.value);
    setSpringTime(value);
  };

  // Test KPI saving function (for debugging)
  const handleTestKpiSave = async () => {
    try {
      setError(null);
      const endTime = Date.now();
      const startTime = trajectoryStart || endTime - 2 * 60 * 1000; // Use recorded start time or default to 2 minutes ago
      const duration = (endTime - startTime) / 1000;

      if (!trajectoryStart) setTrajectoryStart(startTime);
      setTrajectoryEnd(endTime);
      setTrajectoryDuration(duration);

      // Generate random values for sprayingTime and quantityGlueUsed
      const sprayingTime = new Date(
        startTime + Math.floor(Math.random() * (endTime - startTime))
      );
      const quantityGlueUsed = parseFloat((Math.random() * 5 + 5).toFixed(2)); // Between 5 and 10

      // Make the API call to save KPI
      const response = await axios.post(
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/kpis`,
        {
          startDate: new Date(startTime).toISOString(),
          endDate: new Date(endTime).toISOString(),
          sprayingTime: sprayingTime,
          quantityGlueUsed: quantityGlueUsed,
        },
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );

      setLastSavedKpi(response.data);
      setExecutionCount((prev) => prev + 1);

      if (!isGeneratingKpis) {
        startRealTimeUpdates();
      }
    } catch (err: any) {
      setError(`Test save failed: ${err.message || "Unknown error"}`);
    }
  };

  const isButtonDisabled = (
    buttonType: "start" | "stop" | "pause"
  ): boolean => {
    if (!isConnected) return true;
    switch (buttonType) {
      case "start":
        return robotStatus === "running";
      case "stop":
        return robotStatus === "stopped" || robotStatus === "disconnected";
      case "pause":
        return robotStatus !== "running";
      default:
        return false;
    }
  };

  // Get robot speed from state or use UI value
  const getRobotSpeed = (): number => {
    if (robotState && robotState.speed_scaling) {
      return Math.round(robotState.speed_scaling * 100);
    }
    return speed;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {error && !connectionError && (
        <div
          className="lg:col-span-3 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative"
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

      {connectionError && (
        <div
          className="lg:col-span-3 bg-yellow-100 border border-yellow-400 text-yellow-700 px-4 py-3 rounded relative"
          role="alert"
        >
          <span className="block sm:inline font-medium">
            Robot Connection Error
          </span>
          <p className="mt-1">
            Cannot connect to the robot server. Please check that:
          </p>
          <ul className="list-disc ml-5 mt-1">
            <li>The robot server is running at the correct address</li>
            <li>Your network connection is stable</li>
            <li>There are no firewall issues blocking the connection</li>
          </ul>
          <div className="mt-2">
            <button
              onClick={handleReconnect}
              disabled={reconnecting}
              className={`bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-lg transition-colors ${
                reconnecting ? "opacity-50 cursor-not-allowed" : ""
              }`}
            >
              {reconnecting ? "Reconnecting..." : "Try Reconnecting"}
            </button>
          </div>
        </div>
      )}

      <div className="lg:col-span-2 bg-white rounded-lg shadow-md overflow-hidden border border-gray-200">
        <div className="p-4 sm:flex sm:justify-between sm:items-center border-b border-gray-200 flex-wrap">
          {/* Control buttons */}
          <div className="flex flex-col sm:flex-row gap-3 sm:space-x-3 mb-4 sm:mb-0 w-full sm:w-auto">
            <button
              onClick={handleStart}
              className={`${
                isButtonDisabled("start")
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-green-500 hover:bg-green-600"
              } text-white px-4 sm:px-6 py-2 rounded-lg flex items-center justify-center transition-colors w-full sm:w-28`}
              disabled={isButtonDisabled("start")}
            >
              <Play size={18} className="mr-2" />
              Start
            </button>
            <button
              onClick={handleStop}
              className={`${
                isButtonDisabled("stop")
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-red-500 hover:bg-red-600"
              } text-white px-4 sm:px-6 py-2 rounded-lg flex items-center justify-center transition-colors w-full sm:w-28`}
              disabled={isButtonDisabled("stop")}
            >
              <Square size={18} className="mr-2" />
              Stop
            </button>
            <button
              onClick={handlePause}
              disabled={isButtonDisabled("pause")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg ${
                isButtonDisabled("pause")
                  ? "bg-gray-300 cursor-not-allowed"
                  : "bg-yellow-500 hover:bg-yellow-600 text-white"
              }`}
            >
              <Pause size={18} /> Pause
            </button>
          </div>

          {/* Task dropdown */}
          <div className="relative w-full sm:w-auto mt-3 sm:mt-0">
            <button
              onClick={() => setShowTaskDropdown(!showTaskDropdown)}
              className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-lg flex items-center justify-center transition-colors w-full sm:w-auto"
            >
              <List size={18} className="mr-2" />
              Select Task
            </button>
            {showTaskDropdown && (
              <div className="absolute right-0 mt-2 w-full sm:w-64 bg-white border border-gray-200 rounded-md shadow-lg z-10">
                <div className="px-4 py-2 bg-gray-50 border-b border-gray-200">
                  <h4 className="font-semibold">Available Trajectories</h4>
                </div>
                <ul className="max-h-60 overflow-y-auto">
                  {trajectories.map((traj) => (
                    <li
                      key={traj.id}
                      className="border-b border-gray-100 last:border-b-0"
                    >
                      <button
                        onClick={() => handleSelectTask(traj.id, traj.name)}
                        className="w-full text-left px-4 py-2 hover:bg-gray-100 flex justify-between items-center"
                      >
                        <span className="truncate mr-2">{traj.name}</span>
                        <span className="text-xs text-gray-500 whitespace-nowrap">
                          {traj.createdAt
                            ? new Date(traj.createdAt).toLocaleDateString()
                            : ""}
                        </span>
                      </button>
                    </li>
                  ))}
                  {trajectories.length === 0 && (
                    <li className="px-4 py-2 text-gray-500 italic">
                      No trajectories available
                    </li>
                  )}
                </ul>
                <div className="px-4 py-2 bg-gray-50 border-t border-gray-200">
                  <Link
                    href={`/cobots/${cobotReference}/trajectories/create`}
                    className="text-blue-500 hover:text-blue-700 text-sm flex items-center"
                    onClick={() => setShowTaskDropdown(false)}
                  >
                    <Plus size={16} className="mr-1" />
                    Create New Trajectory
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="p-4 h-64 sm:h-80 md:h-96 bg-gray-50 flex flex-col items-center justify-center">
          <div className="text-center w-full h-full flex flex-col items-center justify-center">
            <div className="w-[90%] h-full bg-white border-4 border-gray-200 flex items-center justify-center mx-auto mb-4 shadow-inner overflow-hidden rounded-2xl">
              <Trajectory3DViewer
                points={
                  selectedTask
                    ? trajectories.find((t) => t.name === selectedTask)
                        ?.configuration || []
                    : []
                }
              />
            </div>
            {selectedTask ? (
              <div className="text-sm font-medium text-gray-700 mb-2">
                Current Task:{" "}
                <span className="text-teal-600">{selectedTask}</span>
              </div>
            ) : (
              <div className="text-sm text-gray-500 italic mb-2">
                No task selected
              </div>
            )}
            <div
              className={`text-sm font-medium ${
                robotStatus === "running"
                  ? "text-green-500"
                  : robotStatus === "paused"
                  ? "text-yellow-500"
                  : robotStatus === "disconnected"
                  ? "text-gray-500"
                  : "text-red-500"
              }`}
            >
              Status: {robotStatus}
            </div>
          </div>
        </div>
        {/* Robot state display */}
        <div className="p-4">
          <pre className="bg-gray-50 text-xs rounded p-2 overflow-x-auto h-32 overflow-y-auto">
            {robotState && JSON.stringify(robotState, null, 2)}
          </pre>
        </div>
      </div>

      {/* Sidebar */}
      <div className="space-y-6">
        <div className="bg-white rounded-lg shadow-md overflow-hidden border border-gray-200">
          <div className="p-4 bg-gray-50 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-800">
              Speed Control
            </h3>
          </div>
          <div className="p-6">
            <div className="mb-2">
              <input
                type="range"
                min="10"
                max="100"
                value={speed}
                onChange={(e) => setSpeed(parseInt(e.target.value))}
                className="w-full"
              />
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-gray-500">Min (10%)</span>
              <div className="text-center text-xl font-semibold text-teal-600">
                {getRobotSpeed()}%
              </div>
              <span className="text-xs text-gray-500">Max (100%)</span>
            </div>
          </div>
        </div>

        {/* Process Parameters */}
        <div className="bg-white rounded-lg shadow-md overflow-hidden border border-gray-200">
          <div className="p-4 bg-gray-50 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-800">
              Process Parameters
            </h3>
          </div>
          <div className="p-6 space-y-4">
            {/* Glue Time Control */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Glue Application Time (s)
              </label>
              <div className="flex items-center">
                <input
                  type="range"
                  min="0.5"
                  max="10"
                  step="0.1"
                  value={glueTime}
                  onChange={handleGlueTimeChange}
                  className="w-full mr-3"
                />
                <div className="w-16 text-center text-teal-600 font-semibold">
                  {glueTime.toFixed(1)}s
                </div>
              </div>
            </div>

            {/* Spring Time Control */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Spring Operation Time (s)
              </label>
              <div className="flex items-center">
                <input
                  type="range"
                  min="0.5"
                  max="5"
                  step="0.1"
                  value={springTime}
                  onChange={handleSpringTimeChange}
                  className="w-full mr-3"
                />
                <div className="w-16 text-center text-teal-600 font-semibold">
                  {springTime.toFixed(1)}s
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-md overflow-hidden border border-gray-200">
          <div className="p-4 bg-gray-50 border-b border-gray-200 flex justify-between items-center">
            <h3 className="text-lg font-semibold text-gray-800">
              Real-Time Status
            </h3>
            <button
              onClick={handleTestKpiSave}
              className="text-xs text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-2 py-1 rounded"
            >
              Test KPI Save
            </button>
          </div>
          <div className="p-6 space-y-3">
            <div className="grid grid-cols-2 gap-4">
              {/* Real-time execution metrics */}
              <div className="bg-gray-50 p-3 rounded-lg">
                <div className="text-xs text-gray-500 mb-1">Executions</div>
                <div className="text-xl font-semibold text-teal-600">
                  {executionCount}
                </div>
              </div>

              <div className="bg-gray-50 p-3 rounded-lg">
                <div className="text-xs text-gray-500 mb-1">
                  Connection Time
                </div>
                <div className="text-lg font-semibold text-teal-600">
                  {formatDuration(getUptime())}
                </div>
              </div>

              {robotState && robotState.speed_scaling && (
                <div className="bg-gray-50 p-3 rounded-lg">
                  <div className="text-xs text-gray-500 mb-1">Actual Speed</div>
                  <div className="text-xl font-semibold text-teal-600">
                    {Math.round(robotState.speed_scaling * 100)}%
                  </div>
                </div>
              )}

              {trajectoryDuration !== null && (
                <div className="bg-gray-50 p-3 rounded-lg">
                  <div className="text-xs text-gray-500 mb-1">
                    Last Duration
                  </div>
                  <div className="text-xl font-semibold text-teal-600">
                    {trajectoryDuration.toFixed(2)}s
                  </div>
                </div>
              )}
            </div>

            {/* Trajectory timing information */}
            {trajectoryStart && (
              <div className="mt-4">
                <h4 className="text-sm font-medium text-gray-700 mb-2">
                  Last Execution
                </h4>
                <div className="bg-gray-50 p-3 rounded-lg">
                  <div className="grid grid-cols-1 gap-2">
                    <div>
                      <div className="text-xs text-gray-500">Start Time</div>
                      <div className="text-sm font-medium text-blue-600">
                        {formatDateTime(trajectoryStart)}
                      </div>
                    </div>
                    {trajectoryEnd && (
                      <div>
                        <div className="text-xs text-gray-500">End Time</div>
                        <div className="text-sm font-medium text-blue-600">
                          {formatDateTime(trajectoryEnd)}
                        </div>
                      </div>
                    )}
                    {lastSavedKpi && (
                      <div className="pt-2 mt-2 border-t border-gray-200">
                        <div className="text-xs text-gray-500">Last KPI ID</div>
                        <div className="text-sm font-medium text-green-600">
                          #{lastSavedKpi.id} - Saved
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="mt-4 pt-4 border-t border-gray-100">
              <div className="flex justify-between items-center">
                <span className="font-medium text-gray-700">
                  Connection Status:
                </span>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    isConnected
                      ? "bg-green-100 text-green-800"
                      : connectionError
                      ? "bg-red-100 text-red-800 animate-pulse"
                      : "bg-yellow-100 text-yellow-800"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isConnected
                        ? "bg-green-500"
                        : connectionError
                        ? "bg-red-500"
                        : "bg-yellow-500"
                    } mr-1.5`}
                  ></span>
                  {isConnected
                    ? "Connected"
                    : connectionError
                    ? "Connection Error"
                    : "Disconnected"}
                </span>
              </div>
              {cobot && (
                <div className="text-sm text-gray-500 mt-2">
                  IP Address: {cobot.ipAddress}
                </div>
              )}
              {!isConnected && !reconnecting && (
                <button
                  onClick={handleReconnect}
                  className="mt-2 text-sm text-blue-500 hover:text-blue-700"
                >
                  Reconnect
                </button>
              )}
            </div>
          </div>
        </div>

        <Link
          href={`/cobots/${cobotReference}/trajectories/create`}
          className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-3 rounded-lg flex items-center justify-center transition-colors"
        >
          <Plus size={20} className="mr-2" />
          Create Trajectory
        </Link>
      </div>
    </div>
  );
};

export default Control;
