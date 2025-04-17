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
import { KpiSummary, Kpi } from "./types";
import Report from "../../../../components/report/Report";

interface KpiDashboardProps {
  cobotReference: string;
  kpiSummary: KpiSummary | null;
  isGeneratingKpis: boolean;
  startRealTimeUpdates: () => Promise<void>;
  stopRealTimeUpdates: () => Promise<void>;
}

const KpiDashboard = ({
  cobotReference = "UR-test",
  ...props
}: KpiDashboardProps) => {
  // null means no time period filtering (show all data)
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [data, setData] = useState<Kpi[]>([]);
  const [isGeneratingKpis, setIsGeneratingKpis] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showReportModal, setShowReportModal] = useState(false);
  const [reportStart, setReportStart] = useState<string>("");
  const [reportEnd, setReportEnd] = useState<string>("");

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
    // eslint-disable-next-line
  }, [cobotReference]);

  // Handle time period button clicks
  const handleTabClick = (tabName: string) => {
    if (activeTab === tabName) {
      // If clicking the same tab, toggle it off (set to null)
      setActiveTab(null);
    } else {
      // Otherwise, set the new tab
      setActiveTab(tabName);
    }
  };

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
  const totalSprayingHours = data.reduce((sum, item) => {
    const sprayDate = new Date(item.sprayingTime);
    const hours = sprayDate.getUTCHours();
    const minutes = sprayDate.getUTCMinutes();
    const seconds = sprayDate.getUTCSeconds();
    // Convert everything to hours
    return sum + hours + minutes / 60 + seconds / 3600;
  }, 0);

  // 4. Calculate average time per piece (assuming each record represents one piece)
  const avgTimePerPiece =
    data.length > 0 ? totalOperatingTimeMinutes / data.length : 0;

  // Function to group data by time period (day, month, year) or show all data
  const getGroupedData = (periodType: string | null) => {
    // If no period type is selected, prepare data by day (default behavior)
    if (periodType === null) {
      // 5. Prepare data for operation time chart by day (original implementation)
      const operationTimeByDay: Record<string, number> = {};
      data.forEach((item) => {
        const date = new Date(item.startDate).toLocaleDateString();
        if (!operationTimeByDay[date]) {
          operationTimeByDay[date] = 0;
        }
        const start = new Date(item.startDate);
        const end = new Date(item.endDate);
        operationTimeByDay[date] +=
          (end.getTime() - start.getTime()) / (1000 * 60);
      });

      const operationTimeChartData = Object.keys(operationTimeByDay).map(
        (date) => ({
          date,
          minutes: operationTimeByDay[date],
        })
      );

      // 6. Prepare data for glue usage chart (original implementation)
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

      return { operationTimeChartData, glueUsageChartData };
    }

    // If a period type is selected, group by that period
    const operationTimeByPeriod: Record<string, number> = {};
    const glueUsageByPeriod: Record<string, number> = {};

    data.forEach((item) => {
      const date = new Date(item.startDate);
      let periodKey: string;

      // Group by the selected period
      if (periodType === "day") {
        periodKey = date.toLocaleDateString();
      } else if (periodType === "month") {
        periodKey = `${date.getFullYear()}-${(date.getMonth() + 1)
          .toString()
          .padStart(2, "0")}`;
      } else {
        // year
        periodKey = date.getFullYear().toString();
      }

      // Initialize if not exists
      if (!operationTimeByPeriod[periodKey]) {
        operationTimeByPeriod[periodKey] = 0;
        glueUsageByPeriod[periodKey] = 0;
      }

      // Add data
      const start = new Date(item.startDate);
      const end = new Date(item.endDate);
      operationTimeByPeriod[periodKey] +=
        (end.getTime() - start.getTime()) / (1000 * 60);
      glueUsageByPeriod[periodKey] += item.quantityGlueUsed;
    });

    // Convert to chart data format
    const operationTimeChartData = Object.keys(operationTimeByPeriod).map(
      (period) => ({
        date: period,
        minutes: operationTimeByPeriod[period],
      })
    );

    const glueUsageChartData = Object.keys(glueUsageByPeriod).map((period) => ({
      date: period,
      glueUsed: glueUsageByPeriod[period],
    }));

    return { operationTimeChartData, glueUsageChartData };
  };

  // Get data based on active tab
  const { operationTimeChartData, glueUsageChartData } =
    getGroupedData(activeTab);

  // Group efficiency data by period for the line chart or show all data
  const getEfficiencyData = (periodType: string | null) => {
    // If no period type is selected, use the original efficiency data format
    if (periodType === null) {
      return data.map((item, index) => {
        // Calculate efficiency based on glue usage and operation time
        const start = new Date(item.startDate);
        const end = new Date(item.endDate);
        const operationTimeMin =
          (end.getTime() - start.getTime()) / (1000 * 60);
        // Simulate efficiency (high glue usage with short operation time = lower efficiency)
        const efficiency = Math.min(
          100,
          Math.max(70, 100 - (item.quantityGlueUsed / operationTimeMin) * 10)
        );

        return {
          id: item.id,
          date: new Date(item.startDate).toLocaleDateString(),
          efficiency: Math.round(efficiency),
        };
      });
    }

    // If a period is selected, group by that period
    const efficiencyByPeriod: Record<string, { total: number; count: number }> =
      {};

    data.forEach((item) => {
      const date = new Date(item.startDate);
      let periodKey: string;

      // Group by the selected period
      if (periodType === "day") {
        periodKey = date.toLocaleDateString();
      } else if (periodType === "month") {
        periodKey = `${date.getFullYear()}-${(date.getMonth() + 1)
          .toString()
          .padStart(2, "0")}`;
      } else {
        // year
        periodKey = date.getFullYear().toString();
      }

      // Calculate efficiency
      const start = new Date(item.startDate);
      const end = new Date(item.endDate);
      const operationTimeMin = (end.getTime() - start.getTime()) / (1000 * 60);
      const efficiency = Math.min(
        100,
        Math.max(70, 100 - (item.quantityGlueUsed / operationTimeMin) * 10)
      );

      // Initialize if not exists
      if (!efficiencyByPeriod[periodKey]) {
        efficiencyByPeriod[periodKey] = { total: 0, count: 0 };
      }

      // Add data
      efficiencyByPeriod[periodKey].total += efficiency;
      efficiencyByPeriod[periodKey].count += 1;
    });

    // Calculate averages and format for chart
    return Object.keys(efficiencyByPeriod).map((period, index) => ({
      id: index + 1,
      date: period,
      efficiency: Math.round(
        efficiencyByPeriod[period].total / efficiencyByPeriod[period].count
      ),
    }));
  };

  const efficiencyData = getEfficiencyData(activeTab);

  // 7. Prepare data for pie chart (total glue used vs remaining)
  const totalGlueCapacity = 20; // Assuming 20L capacity from your UI example
  const remainingGlue = totalGlueCapacity - totalGlueUsed;

  const glueStatusData = [
    { name: "Used", value: totalGlueUsed, color: "#14b8a6" },
    { name: "Remaining", value: Math.max(0, remainingGlue), color: "#e2e8f0" },
  ];

  // Get the title for time period display
  const getPeriodTitle = (baseTitle: string) => {
    if (activeTab === null) {
      return `${baseTitle}`;
    }
    return `${baseTitle} by ${
      activeTab.charAt(0).toUpperCase() + activeTab.slice(1)
    }`;
  };

  // Format current date and time
  const currentDateTime = new Date(Date.now() + 60 * 60 * 1000)
    .toISOString()
    .replace("T", " ")
    .slice(0, 19);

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

      {/* Date and time header */}
      <div className="flex justify-between items-center">
        <div className="text-sm text-gray-500">
          Current Date: {currentDateTime}
        </div>
      </div>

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
            {(totalGlueUsed / (totalOperatingTimeMinutes || 1)).toFixed(2)}{" "}
            L/min
          </div>
        </div>
      </div>

      {/* Middle KPI Cards (Wider) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white p-4 rounded-lg shadow border border-gray-200">
          <div className="text-sm text-gray-500 mb-1">Total Spraying Time</div>
          <div className="text-2xl font-semibold text-gray-700">
            {props.kpiSummary?.totalSprayingTime ||
              formatTime(totalSprayingHours * 60)}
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

      {/* Time Period Filter Buttons */}
      <div className="bg-white p-4 rounded-lg shadow border border-gray-200">
        <div className="flex justify-end space-x-2">
          <button
            className={`px-3 py-1 rounded text-sm ${
              activeTab === "day" ? "bg-blue-500 text-white" : "bg-gray-100"
            }`}
            onClick={() => handleTabClick("day")}
          >
            Day
          </button>
          <button
            className={`px-3 py-1 rounded text-sm ${
              activeTab === "month" ? "bg-blue-500 text-white" : "bg-gray-100"
            }`}
            onClick={() => handleTabClick("month")}
          >
            Month
          </button>
          <button
            className={`px-3 py-1 rounded text-sm ${
              activeTab === "year" ? "bg-blue-500 text-white" : "bg-gray-100"
            }`}
            onClick={() => handleTabClick("year")}
          >
            Year
          </button>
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
                  {getPeriodTitle("Operation Time")}
                </div>
                {/* Increased height from h-64 to h-72 */}
                <div className="bg-gray-50 p-4 rounded-lg h-72">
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
              </div>

              {/* Efficiency Chart */}
              <div>
                <div className="text-sm font-medium text-gray-700 mb-2">
                  {getPeriodTitle("Efficiency Metrics")}
                </div>
                {/* Increased height from h-64 to h-72 */}
                <div className="bg-gray-50 p-4 rounded-lg h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={efficiencyData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="date"
                        label={{
                          value:
                            activeTab === null
                              ? "Date"
                              : activeTab === "day"
                              ? "Date"
                              : activeTab === "month"
                              ? "Month"
                              : "Year",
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
                {/* Increased height from h-64 to h-72 */}
                <div className="bg-gray-50 p-4 rounded-lg h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={(() => {
                        // Calculate average glue used per piece by period (day/month/year)
                        const glueUsageByPeriod: Record<string, number> = {};
                        const piecesByPeriod: Record<string, number> = {};
                        data.forEach((item) => {
                          const date = new Date(item.startDate);
                          let periodKey: string;
                          if (activeTab === "day" || !activeTab) {
                            periodKey = date.toLocaleDateString();
                          } else if (activeTab === "month") {
                            periodKey = `${date.getFullYear()}-${(
                              date.getMonth() + 1
                            )
                              .toString()
                              .padStart(2, "0")}`;
                          } else {
                            periodKey = date.getFullYear().toString();
                          }
                          if (!glueUsageByPeriod[periodKey])
                            glueUsageByPeriod[periodKey] = 0;
                          if (!piecesByPeriod[periodKey])
                            piecesByPeriod[periodKey] = 0;
                          glueUsageByPeriod[periodKey] += item.quantityGlueUsed;
                          piecesByPeriod[periodKey] += 1;
                        });
                        return Object.keys(glueUsageByPeriod).map((period) => ({
                          period,
                          avgGluePerPiece:
                            piecesByPeriod[period] > 0
                              ? glueUsageByPeriod[period] /
                                piecesByPeriod[period]
                              : 0,
                          glueUsed: glueUsageByPeriod[period],
                          pieces: piecesByPeriod[period],
                        }));
                      })()}
                    >
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="period" />
                      <YAxis
                        label={{
                          value: "Avg Glue (L)",
                          angle: -90,
                          position: "insideLeft",
                        }}
                        domain={["auto", "auto"]}
                      />
                      <Tooltip
                        formatter={(value: number) => [
                          `${value.toFixed(2)} L`,
                          "Avg Glue / Piece",
                        ]}
                      />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="avgGluePerPiece"
                        name="Avg Glue Used per Piece (L)"
                        stroke="#f59e42"
                        strokeWidth={3}
                        dot={{ r: 4 }}
                        activeDot={{ r: 8 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <div className="text-center mt-2">
                  <div className="text-sm font-medium">
                    Total Capacity: 20L | Used: {totalGlueUsed.toFixed(2)}L |
                    Remaining: {Math.max(0, remainingGlue).toFixed(2)}L
                  </div>
                </div>
              </div>

              {/* Glue Usage by Day Chart */}
              <div>
                <div className="text-sm font-medium text-gray-700 mb-2">
                  {getPeriodTitle("Glue Usage")}
                </div>
                {/* Increased height from h-64 to h-72 */}
                <div className="bg-gray-50 p-4 rounded-lg h-72">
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
        <button
          className="bg-blue-500 hover:bg-blue-600 text-white py-2 px-4 rounded"
          onClick={() => setShowReportModal(true)}
        >
          Report PDF
        </button>
      </div>

      {/* Report Modal */}
      <Report
        open={showReportModal}
        onClose={() => setShowReportModal(false)}
        kpiData={data}
        kpiSummary={props.kpiSummary}
        startDate={reportStart}
        endDate={reportEnd}
        onDateChange={(start, end) => {
          setReportStart(start);
          setReportEnd(end);
        }}
        cobotReference={cobotReference}
      />
    </div>
  );
};

export default KpiDashboard;
