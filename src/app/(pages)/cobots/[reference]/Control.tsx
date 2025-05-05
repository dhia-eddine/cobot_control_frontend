"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import axios from "axios";
import {
  Play,
  Pause,
  Square,
  List,
  Plus,
  Power,
  ShieldOff,
} from "lucide-react";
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

// Helper function
const formatTime = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours}h ${mins}m`;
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

  const {
    start,
    stop,
    pause,
    reconnect,
    sendSetpoints,
    socketStatus,
    isConnected: socketConnected,
    powerOn,
    powerOff,
    brakeRelease,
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

  useEffect(() => {
    if (socketStatus) {
      setRobotStatus(socketStatus);

      if (socketStatus === "connected") {
        setIsConnected(true);
      } else if (socketStatus === "disconnected") {
        setIsConnected(false);
      }
    }

    setIsConnected(socketConnected);
  }, [socketStatus, socketConnected]);

  const handleStart = async () => {
    setError(null);
    try {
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
      console.error("Error starting cobot:", err);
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
      console.error("Error stopping cobot:", err);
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
      console.error("Error pausing cobot:", err);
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
      console.error("Error executing trajectory:", err);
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

  const isButtonDisabled = (
    buttonType:
      | "start"
      | "stop"
      | "pause"
      | "power_on"
      | "power_off"
      | "brake_release"
  ): boolean => {
    if (!isConnected) return true;
    switch (buttonType) {
      case "start":
        return robotStatus === "running";
      case "stop":
        return robotStatus === "stopped" || robotStatus === "disconnected";
      case "pause":
        return robotStatus !== "running";
      case "power_on":
        return robotStatus === "running" || robotStatus === "paused";
      case "power_off":
        return robotStatus === "stopped" || robotStatus === "disconnected";
      case "brake_release":
        return false;
      default:
        return false;
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6">
      {error && !connectionError && (
        <div className="lg:col-span-3 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative">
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
        <div className="lg:col-span-3 bg-yellow-100 border border-yellow-400 text-yellow-700 px-4 py-3 rounded relative">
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

      <div className="lg:col-span-2 bg-white rounded-lg shadow-md overflow-hidden border border-gray-200 flex flex-col">
        <div className="p-4 border-b border-gray-200 flex flex-wrap gap-3 md:gap-4 items-center justify-between">
          {/* Control buttons - wrap and stack on mobile */}
          <div className="flex flex-wrap gap-2 w-full md:w-auto">
            <button
              onClick={handleStart}
              className={`${
                isButtonDisabled("start")
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-green-500 hover:bg-green-600"
              } text-white px-4 py-2 rounded-lg flex items-center justify-center transition-colors w-full sm:w-auto`}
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
              } text-white px-4 py-2 rounded-lg flex items-center justify-center transition-colors w-full sm:w-auto`}
              disabled={isButtonDisabled("stop")}
            >
              <Square size={18} className="mr-2" />
              Stop
            </button>
            <button
              onClick={handlePause}
              className={`${
                isButtonDisabled("pause")
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-yellow-500 hover:bg-yellow-600"
              } text-white px-4 py-2 rounded-lg flex items-center justify-center transition-colors w-full sm:w-auto`}
              disabled={isButtonDisabled("pause")}
            >
              <Pause size={18} className="mr-2" />
              Pause
            </button>
            <button
              onClick={powerOn}
              className={`${
                isButtonDisabled("power_on")
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-blue-500 hover:bg-blue-600"
              } text-white px-4 py-2 rounded-lg flex items-center justify-center transition-colors w-full sm:w-auto`}
              disabled={isButtonDisabled("power_on")}
            >
              <Power size={18} className="mr-2" />
              Power On
            </button>
            <button
              onClick={powerOff}
              className={`${
                isButtonDisabled("power_off")
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-gray-800 hover:bg-gray-900"
              } text-white px-4 py-2 rounded-lg flex items-center justify-center transition-colors w-full sm:w-auto`}
              disabled={isButtonDisabled("power_off")}
            >
              <Power size={18} className="mr-2" />
              Power Off
            </button>
            <button
              onClick={brakeRelease}
              className={`${
                isButtonDisabled("brake_release")
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-teal-500 hover:bg-teal-600"
              } text-white px-4 py-2 rounded-lg flex items-center justify-center transition-colors w-full sm:w-auto`}
              disabled={isButtonDisabled("brake_release")}
            >
              <ShieldOff size={18} className="mr-2" />
              Brake Release
            </button>
          </div>
          {/* Task dropdown */}
          <div className="relative w-full md:w-auto mt-3 md:mt-0 flex-shrink-0">
            <button
              onClick={() => setShowTaskDropdown(!showTaskDropdown)}
              className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-lg flex items-center justify-center transition-colors w-full md:w-auto"
            >
              <List size={18} className="mr-2" />
              Select Task
            </button>
            {showTaskDropdown && (
              <div className="absolute right-0 mt-2 w-full md:w-64 bg-white border border-gray-200 rounded-md shadow-lg z-10">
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

        <div className="p-4 flex-1 flex flex-col h-[300px] sm:h-80 md:h-96 bg-gray-50 items-center justify-center">
          <div className="flex-1 flex flex-col items-center justify-center w-full">
            <div className="w-full h-40 sm:h-48 md:h-64 bg-white border-4 border-gray-200 flex items-center justify-center mx-auto mb-4 shadow-inner overflow-hidden rounded-2xl">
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
        <div className="p-4 overflow-x-auto">
          <pre className="bg-gray-50 text-xs rounded p-2 whitespace-pre-wrap break-all">
            {robotState && JSON.stringify(robotState, null, 2)}
          </pre>
        </div>
      </div>

      {/* Sidebar */}
      <div className="space-y-4 md:space-y-6">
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
                {speed}%
              </div>
              <span className="text-xs text-gray-500">Max (100%)</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-md overflow-hidden border border-gray-200">
          <div className="p-4 bg-gray-50 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-800">Status</h3>
          </div>
          <div className="p-6 space-y-3">
            <div className="grid grid-cols-2 gap-4">
              {kpiSummary && (
                <>
                  {kpiSummary.totalProducedPieces !== undefined && (
                    <div className="bg-gray-50 p-3 rounded-lg">
                      <div className="text-xs text-gray-500 mb-1">
                        Produced Pieces
                      </div>
                      <div className="text-xl font-semibold text-teal-600">
                        {kpiSummary.totalProducedPieces}
                      </div>
                    </div>
                  )}
                  {kpiSummary.totalSprayingTime && (
                    <div className="bg-gray-50 p-3 rounded-lg">
                      <div className="text-xs text-gray-500 mb-1">
                        Total Spraying Time
                      </div>
                      <div className="text-xl font-semibold text-teal-600">
                        {kpiSummary.totalSprayingTime}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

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
          className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-3 rounded-lg flex items-center justify-center transition-colors w-full"
        >
          <Plus size={20} className="mr-2" />
          Create Trajectory
        </Link>
      </div>
    </div>
  );
};

export default Control;
