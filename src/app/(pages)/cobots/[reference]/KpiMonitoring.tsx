import { useState, useEffect } from "react";
import {
  Activity,
  Settings,
  Play,
  Pause,
  Square,
  AlertTriangle,
  Check,
  Droplet,
  Clock,
} from "lucide-react";
import {
  BarChart,
  LineChart,
  PieChart,
  Pie,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Bar,
  Line,
  Cell,
} from "recharts";
import { KpiSummary } from "./types";

// Define the Kpi interface based on your entity structure
interface Kpi {
  id: number;
  cobotReference: string;
  startDate: string;
  endDate: string;
  sprayingTime: string;
  quantityGlueUsed: number;
  createdAt: string;
}

interface KpiDashboardProps {
  cobotReference: string;
  kpiSummary: KpiSummary | null;
  isGeneratingKpis: boolean;
  startRealTimeUpdates: () => Promise<void>;
  stopRealTimeUpdates: () => Promise<void>;
}

const KpiDashboard = ({ cobotReference = "UR-test" }: KpiDashboardProps) => {
  const [activeTab, setActiveTab] = useState("day");
  const [data, setData] = useState<Kpi[]>([]);
  const [isGeneratingKpis, setIsGeneratingKpis] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch KPI data
  const fetchKpiData = async () => {
    try {
      setIsLoading(true);
      const response = await fetch(
        `http://localhost:3000/cobots/${cobotReference}/kpis`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
      if (!response.ok) {
        throw new Error(`Failed to fetch KPIs: ${response.statusText}`);
      }
      const kpiData = await response.json();
      setData(kpiData);
      setIsLoading(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to fetch KPI data");
      setIsLoading(false);
    }
  };

  // Start real-time KPI updates
  const startRealTimeUpdates = async () => {
    try {
      const response = await fetch(
        `http://localhost:3000/cobots/${cobotReference}/kpis-real-time`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
      if (!response.ok) {
        throw new Error(
          `Failed to start real-time updates: ${response.statusText}`
        );
      }
      setIsGeneratingKpis(true);

      // Set up polling to refresh data every 2 seconds
      const intervalId = setInterval(fetchKpiData, 2000);
      return () => clearInterval(intervalId);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to start real-time updates"
      );
    }
  };

  // Stop real-time KPI updates
  const stopRealTimeUpdates = async () => {
    try {
      const response = await fetch(
        `http://localhost:3000/cobots/${cobotReference}/kpis-real-time/stop`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
      if (!response.ok) {
        throw new Error(
          `Failed to stop real-time updates: ${response.statusText}`
        );
      }
      setIsGeneratingKpis(false);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to stop real-time updates"
      );
    }
  };

  useEffect(() => {
    fetchKpiData();

    // Cleanup function
    return () => {
      if (isGeneratingKpis) {
        stopRealTimeUpdates();
      }
    };
  }, [cobotReference]);

  // Process the data for visualization

  // 1. Calculate total quantity of glue used
  const totalGlueUsed = data.reduce(
    (sum, item) => sum + item.quantityGlueUsed,
    0
  );

  // 2. Calculate total operating time
  const totalOperatingTimeMinutes = data.reduce((sum, item) => {
    const start = new Date(item.startDate);
    const end = new Date(item.endDate);
    return sum + (end.getTime() - start.getTime()) / (1000 * 60);
  }, 0);

  // Format minutes into HH:MM:SS
  const formatTime = (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const mins = Math.floor(minutes % 60);
    const secs = Math.floor((minutes % 1) * 60);
    return `${hours.toString().padStart(2, "0")}:${mins
      .toString()
      .padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // 3. Extract spraying time (assuming it's already in minutes from the data)
  const totalSprayingMinutes = data.reduce((sum, item) => {
    // Parse total seconds of the day from the spraying time
    const sprayDate = new Date(item.sprayingTime);
    const hours = sprayDate.getUTCHours();
    const minutes = sprayDate.getUTCMinutes();
    const seconds = sprayDate.getUTCSeconds();
    // Convert to minutes
    return sum + (hours * 60 + minutes + seconds / 60);
  }, 0);

  // 4. Calculate average time per piece (assuming each record represents one piece)
  const avgTimePerPiece =
    data.length > 0 ? totalOperatingTimeMinutes / data.length : 0;

  // 5. Prepare data for operation time chart by day
  const operationTimeByDay: Record<string, number> = {};
  data.forEach((item) => {
    const date = new Date(item.startDate).toLocaleDateString();
    if (!operationTimeByDay[date]) {
      operationTimeByDay[date] = 0;
    }
    const start = new Date(item.startDate);
    const end = new Date(item.endDate);
    operationTimeByDay[date] += (end.getTime() - start.getTime()) / (1000 * 60);
  });

  const operationTimeChartData = Object.keys(operationTimeByDay).map(
    (date) => ({
      date,
      minutes: operationTimeByDay[date],
    })
  );

  // 6. Prepare data for glue usage chart
  const glueUsageByDay: Record<string, number> = {};
  data.forEach((item) => {
    const date = new Date(item.startDate).toLocaleDateString();
    if (!glueUsageByDay[date]) {
      glueUsageByDay[date] = 0;
    }
    glueUsageByDay[date] += item.quantityGlueUsed;
  });

  const glueUsageChartData = Object.keys(glueUsageByDay).map((date) => ({
    date,
    glueUsed: glueUsageByDay[date],
  }));

  // 7. Prepare data for pie chart (total glue used vs remaining)
  const totalGlueCapacity = 20; // Assuming 20L capacity from your UI example
  const remainingGlue = totalGlueCapacity - totalGlueUsed;

  const glueStatusData = [
    { name: "Used", value: totalGlueUsed, color: "#14b8a6" },
    { name: "Remaining", value: Math.max(0, remainingGlue), color: "#e2e8f0" },
  ];

  // 8. Generate efficiency data (simulated for visualization purposes)
  const efficiencyData = data.map((item, index) => {
    // Calculate efficiency based on glue usage and operation time
    const start = new Date(item.startDate);
    const end = new Date(item.endDate);
    const operationTimeMin = (end.getTime() - start.getTime()) / (1000 * 60);
    // Simulate efficiency (high glue usage with short operation time = lower efficiency)
    const efficiency = Math.min(
      100,
      Math.max(70, 100 - (item.quantityGlueUsed / operationTimeMin) * 10)
    );

    return {
      id: item.id,
      date: new Date(item.startDate).toLocaleString(),
      efficiency: Math.round(efficiency),
    };
  });

  return (
    <div className="space-y-6">
      {error && (
        <div
          className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative"
          role="alert"
        >
          <strong className="font-bold">Error! </strong>
          <span className="block sm:inline">{error}</span>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-lg shadow border border-gray-200">
          <div className="text-sm text-gray-500 mb-1">
            Number of Produced Pieces
          </div>
          <div className="text-2xl font-semibold text-gray-700">
            {data.length}
          </div>
        </div>

        <div className="bg-white p-4 rounded-lg shadow border border-gray-200">
          <div className="text-sm text-gray-500 mb-1">Total Quantity Glue</div>
          <div className="text-2xl font-semibold text-gray-700">
            {totalGlueUsed.toFixed(2)} L
          </div>
        </div>

        <div className="bg-white p-4 rounded-lg shadow border border-gray-200">
          <div className="text-sm text-gray-500 mb-1">Total Operating Time</div>
          <div className="text-2xl font-semibold text-gray-700">
            {formatTime(totalOperatingTimeMinutes)}
          </div>
        </div>

        <div className="bg-white p-4 rounded-lg shadow border border-gray-200">
          <div className="text-sm text-gray-500 mb-1">Total Flow of Spray</div>
          <div className="text-2xl font-semibold text-gray-700">
            {(totalGlueUsed / totalOperatingTimeMinutes).toFixed(2)} L/min
          </div>
        </div>
      </div>

      {/* Middle KPI Cards (Wider) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white p-4 rounded-lg shadow border border-gray-200">
          <div className="text-sm text-gray-500 mb-1">Total Spraying Time</div>
          <div className="text-2xl font-semibold text-gray-700">
            {formatTime(totalSprayingMinutes)}
          </div>
        </div>

        <div className="bg-white p-4 rounded-lg shadow border border-gray-200">
          <div className="text-sm text-gray-500 mb-1">
            Average Time Per Piece
          </div>
          <div className="text-2xl font-semibold text-gray-700">
            {formatTime(avgTimePerPiece)}
          </div>
        </div>
      </div>

      {/* Performance Dashboard */}
      <div className="bg-white rounded-lg shadow border border-gray-200 overflow-hidden">
        <div className="p-4 border-b border-gray-200 flex justify-between items-center">
          <h3 className="text-lg font-semibold text-gray-800">
            Performance Dashboard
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

        <div className="p-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left side - Operation Time Chart */}
            <div>
              <div className="mb-4">
                <div className="text-sm font-medium text-gray-700 mb-2">
                  Operation Time by Day
                </div>
                <div className="bg-gray-100 p-4 rounded-lg h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={operationTimeChartData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis
                        label={{
                          value: "Minutes",
                          angle: -90,
                          position: "insideLeft",
                        }}
                      />
                      <Tooltip
                        formatter={(value: number) => [
                          `${value.toFixed(2)} mins`,
                          "Operation Time",
                        ]}
                      />
                      <Legend />
                      <Bar
                        dataKey="minutes"
                        name="Operation Time (min)"
                        fill="#3b82f6"
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="mt-3 flex justify-end space-x-2">
                  <button
                    className={`px-3 py-1 rounded text-sm ${
                      activeTab === "day" ? "bg-gray-200" : "bg-gray-100"
                    }`}
                    onClick={() => setActiveTab("day")}
                  >
                    Day
                  </button>
                  <button
                    className={`px-3 py-1 rounded text-sm ${
                      activeTab === "month" ? "bg-gray-200" : "bg-gray-100"
                    }`}
                    onClick={() => setActiveTab("month")}
                  >
                    Month
                  </button>
                  <button
                    className={`px-3 py-1 rounded text-sm ${
                      activeTab === "year" ? "bg-gray-200" : "bg-gray-100"
                    }`}
                    onClick={() => setActiveTab("year")}
                  >
                    Year
                  </button>
                </div>
              </div>

              {/* Efficiency Chart */}
              <div>
                <div className="text-sm font-medium text-gray-700 mb-2">
                  Efficiency Metrics
                </div>
                <div className="bg-gray-100 p-4 rounded-lg h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={efficiencyData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="id"
                        label={{
                          value: "Operation ID",
                          position: "insideBottom",
                          offset: -5,
                        }}
                      />
                      <YAxis
                        domain={[60, 100]}
                        label={{
                          value: "Efficiency %",
                          angle: -90,
                          position: "insideLeft",
                        }}
                      />
                      <Tooltip
                        formatter={(value: number) => [
                          `${value}%`,
                          "Efficiency",
                        ]}
                      />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="efficiency"
                        name="Efficiency (%)"
                        stroke="#10b981"
                        strokeWidth={2}
                        dot={{ r: 4 }}
                        activeDot={{ r: 8 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Right side - Glue Usage */}
            <div>
              <div className="mb-4">
                <div className="text-sm font-medium text-gray-700 mb-2">
                  Glue Usage
                </div>
                <div className="bg-gray-100 p-4 rounded-lg h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={glueStatusData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        fill="#8884d8"
                        paddingAngle={5}
                        dataKey="value"
                        label={({
                          name,
                          percent,
                        }: {
                          name: string;
                          percent: number;
                        }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                      >
                        {glueStatusData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value: number) => `${value.toFixed(2)}L`}
                      />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="text-center mt-2">
                  <div className="text-sm font-medium">
                    Total Capacity: 520L | Used: {totalGlueUsed.toFixed(2)}L |
                    Remaining: {Math.max(0, remainingGlue).toFixed(2)}L
                  </div>
                </div>
              </div>

              {/* Glue Usage by Day Chart */}
              <div>
                <div className="text-sm font-medium text-gray-700 mb-2">
                  Glue Usage by Day
                </div>
                <div className="bg-gray-100 p-4 rounded-lg h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={glueUsageChartData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis
                        label={{
                          value: "Liters",
                          angle: -90,
                          position: "insideLeft",
                        }}
                      />
                      <Tooltip
                        formatter={(value: number) => [
                          `${value.toFixed(2)}L`,
                          "Glue Used",
                        ]}
                      />
                      <Legend />
                      <Bar
                        dataKey="glueUsed"
                        name="Glue Used (L)"
                        fill="#14b8a6"
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Activities Section */}
      <div className="bg-white rounded-lg shadow border border-gray-200 overflow-hidden">
        <div className="p-4 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-800">
            Recent Activities
          </h3>
        </div>

        <div className="p-4">
          <div className="flex flex-col space-y-3">
            {data
              .slice(-4)
              .reverse()
              .map((item, index) => {
                // Calculate activities based on the data
                const operationTime = (
                  (new Date(item.endDate).getTime() -
                    new Date(item.startDate).getTime()) /
                  (1000 * 60)
                ).toFixed(1);
                const formattedDate = new Date(item.createdAt).toLocaleString();

                return (
                  <div key={item.id} className="flex items-center">
                    <div className="flex-shrink-0 h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
                      <Clock size={18} className="text-blue-600" />
                    </div>
                    <div className="ml-3">
                      <div className="text-sm font-medium text-gray-900">
                        Operation #{item.id} - Used{" "}
                        {item.quantityGlueUsed.toFixed(2)}L of glue over{" "}
                        {operationTime} minutes
                      </div>
                      <div className="text-xs text-gray-500">
                        {formattedDate}
                      </div>
                    </div>
                  </div>
                );
              })}

            {/* Additional simulated activities */}
            <div className="flex items-center">
              <div className="flex-shrink-0 h-10 w-10 rounded-full bg-green-100 flex items-center justify-center">
                <Check size={18} className="text-green-600" />
              </div>
              <div className="ml-3">
                <div className="text-sm font-medium text-gray-900">
                  Task completed: Assembly line 1
                </div>
                <div className="text-xs text-gray-500">
                  {new Date().toLocaleString()}
                </div>
              </div>
            </div>

            <div className="flex items-center">
              <div className="flex-shrink-0 h-10 w-10 rounded-full bg-red-100 flex items-center justify-center">
                <AlertTriangle size={18} className="text-red-600" />
              </div>
              <div className="ml-3">
                <div className="text-sm font-medium text-gray-900">
                  Alert: temperature is high
                </div>
                <div className="text-xs text-gray-500">
                  {new Date(Date.now() - 1800000).toLocaleString()}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Control Buttons */}
      <div className="flex justify-end space-x-4">
        <button className="bg-teal-500 hover:bg-teal-600 text-white py-2 px-4 rounded">
          cobot 1 control
        </button>
        <button className="bg-blue-500 hover:bg-blue-600 text-white py-2 px-4 rounded">
          rapport
        </button>
      </div>
    </div>
  );
};

export default KpiDashboard;
