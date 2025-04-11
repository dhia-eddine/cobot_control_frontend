"use client";
import { useState } from "react";
import Link from "next/link";
import axios from "axios";
import { Play, Pause, Square, List, Plus } from "lucide-react";
import cobot_img from "@/lib/images/cobot_img.png";

// Required types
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

interface KpiSummary {
  totalProducedPieces: number;
  totalSprayingTime: string;
  status: string;
  temperature?: number;
  uptime?: number;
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
  status,
  setStatus,
  startRealTimeUpdates,
  stopRealTimeUpdates,
}: ControlProps) => {
  const [speed, setSpeed] = useState<number>(60);
  const [selectedTask, setSelectedTask] = useState<string | null>(null);
  const [showTaskDropdown, setShowTaskDropdown] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleStart = async () => {
    try {
      await axios.post(
        `http://localhost:3000/cobots/${cobotReference}/start`,
        { speed },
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
      setError("Failed to start cobot. Please try again.");
      console.error("Error starting cobot:", err);
    }
  };

  const handleStop = async () => {
    try {
      await axios.post(
        `http://localhost:3000/cobots/${cobotReference}/stop`,
        {},
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
      setStatus("Stopped");
      if (isGeneratingKpis) {
        stopRealTimeUpdates();
      }
    } catch (err) {
      setError("Failed to stop cobot. Please try again.");
      console.error("Error stopping cobot:", err);
    }
  };

  const handlePause = async () => {
    try {
      await axios.post(
        `http://localhost:3000/cobots/${cobotReference}/pause`,
        {},
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
      setStatus("Paused");
    } catch (err) {
      setError("Failed to pause cobot. Please try again.");
      console.error("Error pausing cobot:", err);
    }
  };

  const handleExecuteTrajectory = async (trajectoryId: number) => {
    try {
      await axios.post(
        `http://localhost:3000/cobots/${cobotReference}/trajectories/${trajectoryId}/execute`,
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

  const handleSelectTask = (trajectoryId: number, name: string) => {
    setSelectedTask(name);
    setShowTaskDropdown(false);
    handleExecuteTrajectory(trajectoryId);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {error && (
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
      <div className="lg:col-span-2 bg-white rounded-lg shadow-md overflow-hidden border border-gray-200">
        <div className="p-4 sm:flex sm:justify-between sm:items-center border-b border-gray-200 flex-wrap">
          {/* Control buttons - stack vertically on mobile, flex on larger screens */}
          <div className="flex flex-col sm:flex-row gap-3 sm:space-x-3 mb-4 sm:mb-0 w-full sm:w-auto">
            <button
              onClick={handleStart}
              className={`${
                status === "Running"
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-green-500 hover:bg-green-600"
              } text-white px-4 sm:px-6 py-2 rounded-lg flex items-center justify-center transition-colors w-full sm:w-28`}
              disabled={status === "Running"}
            >
              <Play size={18} className="mr-2" />
              Start
            </button>
            <button
              onClick={handleStop}
              className={`${
                status === "Stopped"
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-red-500 hover:bg-red-600"
              } text-white px-4 sm:px-6 py-2 rounded-lg flex items-center justify-center transition-colors w-full sm:w-28`}
              disabled={status === "Stopped"}
            >
              <Square size={18} className="mr-2" />
              Stop
            </button>
            <button
              onClick={handlePause}
              className={`${
                status !== "Running"
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-yellow-500 hover:bg-yellow-600"
              } text-white px-4 sm:px-6 py-2 rounded-lg flex items-center justify-center transition-colors w-full sm:w-28`}
              disabled={status !== "Running"}
            >
              <Pause size={18} className="mr-2" />
              Pause
            </button>
          </div>

          {/* Task dropdown - full width on mobile, auto on larger screens */}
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
                          {new Date(
                            traj.createdAt as Date
                          ).toLocaleDateString()}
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
          {/* Robot visualization - responsive sizing */}
          <div className="text-center">
            <div className="w-48 h-48 sm:w-56 sm:h-56 md:w-64 md:h-64 bg-white rounded-full border-4 border-gray-200 flex items-center justify-center mx-auto mb-4 shadow-inner">
              <img
                src={cobot_img.src}
                alt="Robot visualization"
                className="max-h-full max-w-full"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src =
                    "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyMDAiIGhlaWdodD0iMjAwIiB2aWV3Qm94PSIwIDAgMjAwIDIwMCI+PGNpcmNsZSBjeD0iMTAwIiBjeT0iMTAwIiByPSI5MCIgZmlsbD0iI2YwZjBmMCIgc3Ryb2tlPSIjZGRkIiBzdHJva2Utd2lkdGg9IjQiLz48Y2lyY2xlIGN4PSI3MCIgY3k9IjgwIiByPSIxMCIgZmlsbD0iIzAwOTk5OSIvPjxjaXJjbGUgY3g9IjEzMCIgY3k9IjgwIiByPSIxMCIgZmlsbD0iIzAwOTk5OSIvPjxwYXRoIGQ9Ik03MCwxMzAgQzkwLDE1MCAxMTAsMTUwIDEzMCwxMzAiIHN0cm9rZT0iIzAwOTk5OSIgc3Ryb2tlLXdpZHRoPSI0IiBmaWxsPSJub25lIi8+PC9zdmc+";
                }}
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
                status === "Running"
                  ? "text-green-500"
                  : status === "Paused"
                  ? "text-yellow-500"
                  : "text-red-500"
              }`}
            >
              Status: {status}
            </div>
          </div>
        </div>
      </div>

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

                  {kpiSummary.temperature !== undefined && (
                    <div className="bg-gray-50 p-3 rounded-lg">
                      <div className="text-xs text-gray-500 mb-1">
                        Temperature
                      </div>
                      <div className="text-xl font-semibold text-teal-600">
                        {kpiSummary.temperature}°C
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

                  {kpiSummary.uptime !== undefined && (
                    <div className="bg-gray-50 p-3 rounded-lg">
                      <div className="text-xs text-gray-500 mb-1">Uptime</div>
                      <div className="text-xl font-semibold text-teal-600">
                        {formatTime(kpiSummary.uptime)}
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
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                  <span className="h-2 w-2 rounded-full bg-green-500 mr-1.5"></span>
                  Connected
                </span>
              </div>
              {cobot && (
                <div className="text-sm text-gray-500 mt-2">
                  IP Address: {cobot.ipAddress}
                </div>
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
