"use client";
import { Activity, Settings, Play, Pause, Square } from "lucide-react";

interface KpiSummary {
  totalProducedPieces: number;
  totalSprayingTime: string;
  status: string;
  temperature?: number;
  uptime?: number;
}

interface KpiMonitoringProps {
  cobotReference: string;
  kpiSummary: KpiSummary | null;
  isGeneratingKpis: boolean;
  startRealTimeUpdates: () => void;
  stopRealTimeUpdates: () => void;
}

const formatTime = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours}h ${mins}m`;
};

const KpiMonitoring = ({
  cobotReference,
  kpiSummary,
  isGeneratingKpis,
  startRealTimeUpdates,
  stopRealTimeUpdates,
}: KpiMonitoringProps) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-white rounded-lg shadow-md overflow-hidden border border-gray-200">
        <div className="p-4 bg-gray-50 border-b border-gray-200 flex justify-between items-center">
          <h3 className="text-lg font-semibold text-gray-800">
            Performance Metrics
          </h3>
          <button
            onClick={() =>
              isGeneratingKpis ? stopRealTimeUpdates() : startRealTimeUpdates()
            }
            className={`px-3 py-1 rounded text-sm ${
              isGeneratingKpis
                ? "bg-red-100 text-red-700 hover:bg-red-200"
                : "bg-green-100 text-green-700 hover:bg-green-200"
            }`}
          >
            {isGeneratingKpis ? "Stop Updates" : "Start Real-time Updates"}
          </button>
        </div>
        <div className="p-6 h-96 flex items-center justify-center">
          {/* This would be replaced with actual charts */}
          <div className="text-center w-full">
            <Activity size={64} className="mx-auto mb-4 text-gray-300" />
            <div className="text-gray-500 italic mb-4">
              Performance chart visualization would appear here
            </div>
            {kpiSummary && (
              <div className="grid grid-cols-2 gap-4 max-w-md mx-auto">
                <div className="bg-gray-50 p-3 rounded-lg">
                  <div className="text-xs text-gray-500 mb-1">
                    Produced Pieces
                  </div>
                  <div className="text-2xl font-semibold text-teal-600">
                    {kpiSummary.totalProducedPieces}
                  </div>
                </div>

                <div className="bg-gray-50 p-3 rounded-lg">
                  <div className="text-xs text-gray-500 mb-1">Temperature</div>
                  <div className="text-2xl font-semibold text-teal-600">
                    {kpiSummary.temperature || "N/A"}°C
                  </div>
                </div>

                <div className="bg-gray-50 p-3 rounded-lg">
                  <div className="text-xs text-gray-500 mb-1">
                    Total Spraying Time
                  </div>
                  <div className="text-2xl font-semibold text-teal-600">
                    {kpiSummary.totalSprayingTime || "N/A"}
                  </div>
                </div>

                <div className="bg-gray-50 p-3 rounded-lg">
                  <div className="text-xs text-gray-500 mb-1">Uptime</div>
                  <div className="text-2xl font-semibold text-teal-600">
                    {kpiSummary.uptime ? formatTime(kpiSummary.uptime) : "N/A"}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-md overflow-hidden border border-gray-200">
        <div className="p-4 bg-gray-50 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-800">Glue Usage</h3>
        </div>
        <div className="p-6 h-96 flex items-center justify-center">
          {/* This would be replaced with actual charts */}
          <div className="text-center w-full">
            <Settings size={64} className="mx-auto mb-4 text-gray-300" />
            <div className="text-gray-500 italic mb-4">
              Glue usage chart visualization would appear here
            </div>
            <div className="grid grid-cols-2 gap-4 max-w-md mx-auto">
              <div className="bg-gray-50 p-3 rounded-lg">
                <div className="text-xs text-gray-500 mb-1">Today's Usage</div>
                <div className="text-2xl font-semibold text-teal-600">
                  1.2 L
                </div>
              </div>

              <div className="bg-gray-50 p-3 rounded-lg">
                <div className="text-xs text-gray-500 mb-1">Weekly Usage</div>
                <div className="text-2xl font-semibold text-teal-600">
                  8.5 L
                </div>
              </div>

              <div className="bg-gray-50 p-3 rounded-lg">
                <div className="text-xs text-gray-500 mb-1">Efficiency</div>
                <div className="text-2xl font-semibold text-teal-600">92%</div>
              </div>

              <div className="bg-gray-50 p-3 rounded-lg">
                <div className="text-xs text-gray-500 mb-1">Remaining</div>
                <div className="text-2xl font-semibold text-teal-600">
                  3.5 L
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="lg:col-span-2 bg-white rounded-lg shadow-md overflow-hidden border border-gray-200">
        <div className="p-4 bg-gray-50 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-800">
            Recent Activity
          </h3>
        </div>
        <div className="p-4">
          <div className="flex flex-col space-y-3">
            <div className="flex items-center">
              <div className="flex-shrink-0 h-10 w-10 rounded-full bg-green-100 flex items-center justify-center">
                <Play size={18} className="text-green-600" />
              </div>
              <div className="ml-3">
                <div className="text-sm font-medium text-gray-900">
                  Cobot Started
                </div>
                <div className="text-xs text-gray-500">
                  {new Date().toLocaleDateString()}{" "}
                  {new Date().toLocaleTimeString()}
                </div>
              </div>
            </div>
            <div className="flex items-center">
              <div className="flex-shrink-0 h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
                <Settings size={18} className="text-blue-600" />
              </div>
              <div className="ml-3">
                <div className="text-sm font-medium text-gray-900">
                  Speed Adjusted to 60%
                </div>
                <div className="text-xs text-gray-500">
                  {new Date().toLocaleDateString()}{" "}
                  {new Date().toLocaleTimeString()}
                </div>
              </div>
            </div>
            <div className="flex items-center">
              <div className="flex-shrink-0 h-10 w-10 rounded-full bg-yellow-100 flex items-center justify-center">
                <Pause size={18} className="text-yellow-600" />
              </div>
              <div className="ml-3">
                <div className="text-sm font-medium text-gray-900">
                  Cobot Paused
                </div>
                <div className="text-xs text-gray-500">
                  {new Date(Date.now() - 3600000).toLocaleDateString()}{" "}
                  {new Date(Date.now() - 3600000).toLocaleTimeString()}
                </div>
              </div>
            </div>
            <div className="flex items-center">
              <div className="flex-shrink-0 h-10 w-10 rounded-full bg-red-100 flex items-center justify-center">
                <Square size={18} className="text-red-600" />
              </div>
              <div className="ml-3">
                <div className="text-sm font-medium text-gray-900">
                  Cobot Stopped
                </div>
                <div className="text-xs text-gray-500">
                  {new Date(Date.now() - 86400000).toLocaleDateString()}{" "}
                  {new Date(Date.now() - 86400000).toLocaleTimeString()}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default KpiMonitoring;
