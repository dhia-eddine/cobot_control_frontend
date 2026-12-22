import React, { useState, useEffect } from "react";
import {
  Activity,
  Clock,
  Droplet,
  FileDown,
  Package,
  Radio,
  SprayCan,
  Timer,
} from "lucide-react";
import {
  BarChart,
  LineChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Bar,
  Line,
} from "recharts";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ErrorAlert } from "@/components/feedback/states";
import { KpiSummary, Kpi } from "./types";
import Report from "../../../../components/report/Report";
import { API_CONFIG } from "@/configs";

interface User {
  id: number;
  name: string;
  email: string;
  role: "admin" | "operator";
}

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
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [data, setData] = useState<Kpi[]>([]);
  const [isGeneratingKpis, setIsGeneratingKpis] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showReportModal, setShowReportModal] = useState(false);
  const [reportStart, setReportStart] = useState<string>("");
  const [reportEnd, setReportEnd] = useState<string>("");

  // --- State for Current User ---
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  // Fetch KPI data
  const fetchKpiData = async () => {
    try {
      setIsLoading(true);
      const response = await fetch(
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/kpis`,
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

  // --- Fetch Current User (for role) ---
  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      setCurrentUser(null);
      return;
    }
    try {
      const payload = JSON.parse(atob(token.split(".")[1]));
      const userId = payload.sub;
      fetch(`${API_CONFIG.API_URL}/users/${userId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((user: User | null) => {
          if (user && (user.role === "admin" || user.role === "operator")) {
            setCurrentUser(user);
          } else {
            setCurrentUser(null);
          }
        })
        .catch(() => setCurrentUser(null));
    } catch {
      setCurrentUser(null);
    }
  }, []);

  // Start real-time KPI updates
  const startRealTimeUpdates = async () => {
    try {
      const response = await fetch(
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/kpis-real-time`,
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
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/kpis-real-time/stop`,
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
      setActiveTab(null);
    } else {
      setActiveTab(tabName);
    }
  };

  // Always sort the raw data by startDate ascending for charts
  const sortedData = [...data].sort(
    (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
  );

  // 1. Calculate total quantity of glue used
  const totalGlueUsed = sortedData.reduce(
    (sum, item) => sum + (item.quantityGlueUsed ?? 0),
    0
  );

  // 2. Calculate total operating time
  const totalOperatingTimeMinutes = sortedData.reduce((sum, item) => {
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

  // 3. Extract spraying time
  const totalSprayingMinutes = sortedData.reduce((sum, item) => {
    const sprayingSec =
      typeof item.sprayingTime === "number" && !isNaN(item.sprayingTime)
        ? item.sprayingTime
        : 0;
    return sum + sprayingSec / 60;
  }, 0);

  // 4. Calculate average time per piece
  const avgTimePerPiece =
    sortedData.length > 0 ? totalOperatingTimeMinutes / sortedData.length : 0;

  // Function to group data by time period (day, month, year) or show all data
  const getGroupedData = (periodType: string | null) => {
    if (periodType === null) {
      const operationTimeByDay: Record<string, number> = {};
      sortedData.forEach((item) => {
        const date = new Date(item.startDate).toLocaleDateString();
        if (!operationTimeByDay[date]) {
          operationTimeByDay[date] = 0;
        }
        const start = new Date(item.startDate);
        const end = new Date(item.endDate);
        operationTimeByDay[date] +=
          (end.getTime() - start.getTime()) / (1000 * 60);
      });

      const operationTimeChartData = Object.keys(operationTimeByDay)
        .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())
        .map((date) => ({
          date,
          minutes: operationTimeByDay[date],
        }));

      const glueUsageByDay: Record<string, number> = {};
      sortedData.forEach((item) => {
        const date = new Date(item.startDate).toLocaleDateString();
        if (!glueUsageByDay[date]) {
          glueUsageByDay[date] = 0;
        }
        glueUsageByDay[date] += item.quantityGlueUsed ?? 0;
      });

      const glueUsageChartData = Object.keys(glueUsageByDay)
        .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())
        .map((date) => ({
          date,
          glueUsed: glueUsageByDay[date],
        }));

      return { operationTimeChartData, glueUsageChartData };
    }

    const operationTimeByPeriod: Record<string, number> = {};
    const glueUsageByPeriod: Record<string, number> = {};

    sortedData.forEach((item) => {
      const date = new Date(item.startDate);
      let periodKey: string;

      if (periodType === "day") {
        periodKey = date.toLocaleDateString();
      } else if (periodType === "month") {
        periodKey = `${date.getFullYear()}-${(date.getMonth() + 1)
          .toString()
          .padStart(2, "0")}`;
      } else {
        periodKey = date.getFullYear().toString();
      }

      if (!operationTimeByPeriod[periodKey]) {
        operationTimeByPeriod[periodKey] = 0;
        glueUsageByPeriod[periodKey] = 0;
      }

      const start = new Date(item.startDate);
      const end = new Date(item.endDate);
      operationTimeByPeriod[periodKey] +=
        (end.getTime() - start.getTime()) / (1000 * 60);
      glueUsageByPeriod[periodKey] += item.quantityGlueUsed ?? 0;
    });

    const sortFn = (a: string, b: string) => {
      if (periodType === "year") {
        return parseInt(a) - parseInt(b);
      }
      return new Date(a).getTime() - new Date(b).getTime();
    };

    const operationTimeChartData = Object.keys(operationTimeByPeriod)
      .sort(sortFn)
      .map((period) => ({
        date: period,
        minutes: operationTimeByPeriod[period],
      }));

    const glueUsageChartData = Object.keys(glueUsageByPeriod)
      .sort(sortFn)
      .map((period) => ({
        date: period,
        glueUsed: glueUsageByPeriod[period],
      }));

    return { operationTimeChartData, glueUsageChartData };
  };

  const { operationTimeChartData, glueUsageChartData } =
    getGroupedData(activeTab);

  const getEfficiencyData = (periodType: string | null) => {
    if (periodType === null) {
      return sortedData.map((item, index) => {
        const start = new Date(item.startDate);
        const end = new Date(item.endDate);
        const operationTimeMin =
          (end.getTime() - start.getTime()) / (1000 * 60);
        const efficiency = Math.min(
          100,
          Math.max(
            70,
            100 - ((item.quantityGlueUsed ?? 0) / (operationTimeMin || 1)) * 10
          )
        );

        return {
          id: item.id,
          date: new Date(item.startDate).toLocaleDateString(),
          efficiency: parseFloat(efficiency.toFixed(1)),
        };
      });
    }

    const efficiencyByPeriod: Record<string, { total: number; count: number }> =
      {};

    sortedData.forEach((item) => {
      const date = new Date(item.startDate);
      let periodKey: string;

      if (periodType === "day") {
        periodKey = date.toLocaleDateString();
      } else if (periodType === "month") {
        periodKey = `${date.getFullYear()}-${(date.getMonth() + 1)
          .toString()
          .padStart(2, "0")}`;
      } else {
        periodKey = date.getFullYear().toString();
      }

      const start = new Date(item.startDate);
      const end = new Date(item.endDate);
      const operationTimeMin = (end.getTime() - start.getTime()) / (1000 * 60);
      const efficiency = Math.min(
        100,
        Math.max(
          70,
          100 - ((item.quantityGlueUsed ?? 0) / (operationTimeMin || 1)) * 10
        )
      );

      if (!efficiencyByPeriod[periodKey]) {
        efficiencyByPeriod[periodKey] = { total: 0, count: 0 };
      }

      efficiencyByPeriod[periodKey].total += efficiency;
      efficiencyByPeriod[periodKey].count += 1;
    });

    const sortFn = (a: string, b: string) => {
      if (periodType === "year") {
        return parseInt(a) - parseInt(b);
      }
      return new Date(a).getTime() - new Date(b).getTime();
    };

    return Object.keys(efficiencyByPeriod)
      .sort(sortFn)
      .map((period, index) => ({
        id: index + 1,
        date: period,
        efficiency: Math.round(
          efficiencyByPeriod[period].total / efficiencyByPeriod[period].count
        ),
      }));
  };

  const efficiencyData = getEfficiencyData(activeTab);

  const totalGlueCapacity = 20;
  const remainingGlue = totalGlueCapacity - totalGlueUsed;

  const glueStatusData = [
    { name: "Used", value: totalGlueUsed, color: "#14b8a6" },
    { name: "Remaining", value: Math.max(0, remainingGlue), color: "#e2e8f0" },
  ];

  const getPeriodTitle = (baseTitle: string) => {
    if (activeTab === null) {
      return `${baseTitle}`;
    }
    return `${baseTitle} by ${
      activeTab.charAt(0).toUpperCase() + activeTab.slice(1)
    }`;
  };

  const currentDateTime = new Date(Date.now() + 60 * 60 * 1000)
    .toISOString()
    .replace("T", " ")
    .slice(0, 19);

  // Average glue used per piece, grouped by the selected period
  const avgGlueData = (() => {
    const glueUsageByPeriod: Record<string, number> = {};
    const piecesByPeriod: Record<string, number> = {};
    sortedData.forEach((item) => {
      const date = new Date(item.startDate);
      let periodKey: string;
      if (activeTab === "day" || !activeTab) {
        periodKey = date.toLocaleDateString();
      } else if (activeTab === "month") {
        periodKey = `${date.getFullYear()}-${(date.getMonth() + 1)
          .toString()
          .padStart(2, "0")}`;
      } else {
        periodKey = date.getFullYear().toString();
      }
      if (!glueUsageByPeriod[periodKey]) glueUsageByPeriod[periodKey] = 0;
      if (!piecesByPeriod[periodKey]) piecesByPeriod[periodKey] = 0;
      glueUsageByPeriod[periodKey] += item.quantityGlueUsed ?? 0;
      piecesByPeriod[periodKey] += 1;
    });
    const sortFn = (a: string, b: string) => {
      if (activeTab === "year") return parseInt(a) - parseInt(b);
      return new Date(a).getTime() - new Date(b).getTime();
    };
    return Object.keys(glueUsageByPeriod)
      .sort(sortFn)
      .map((period) => ({
        period,
        avgGluePerPiece:
          piecesByPeriod[period] > 0
            ? glueUsageByPeriod[period] / piecesByPeriod[period]
            : 0,
        glueUsed: glueUsageByPeriod[period],
        pieces: piecesByPeriod[period],
      }));
  })();

  const glueUsedPct = Math.min(
    100,
    Math.max(0, (totalGlueUsed / totalGlueCapacity) * 100)
  );

  const stats = [
    {
      label: "Produced pieces",
      value: String(sortedData.length),
      icon: <Package />,
    },
    {
      label: "Glue used",
      value: `${totalGlueUsed.toFixed(2)} L`,
      icon: <Droplet />,
    },
    {
      label: "Operating time",
      value: formatTime(totalOperatingTimeMinutes),
      icon: <Clock />,
    },
    {
      label: "Spray flow",
      value: `${(totalGlueUsed / (totalOperatingTimeMinutes || 1)).toFixed(2)} L/min`,
      icon: <Activity />,
    },
    {
      label: "Spraying time",
      value:
        props.kpiSummary?.totalSprayingTime || formatTime(totalSprayingMinutes),
      icon: <SprayCan />,
    },
    {
      label: "Avg. time per piece",
      value: formatTime(avgTimePerPiece),
      icon: <Timer />,
    },
  ];

  return (
    <div className="space-y-6">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={activeTab ?? "all"}
          onValueChange={(v) => setActiveTab(v === "all" ? null : v)}
        >
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="day">Day</TabsTrigger>
            <TabsTrigger value="month">Month</TabsTrigger>
            <TabsTrigger value="year">Year</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 hidden text-xs text-muted-foreground tabular-nums md:inline">
            {currentDateTime}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              isGeneratingKpis ? stopRealTimeUpdates() : startRealTimeUpdates()
            }
          >
            {isGeneratingKpis ? (
              <>
                <span className="size-2 animate-pulse rounded-full bg-success" />
                Stop live updates
              </>
            ) : (
              <>
                <Radio /> Live updates
              </>
            )}
          </Button>
          {currentUser?.role === "admin" && (
            <Button size="sm" onClick={() => setShowReportModal(true)}>
              <FileDown /> Export PDF
            </Button>
          )}
        </div>
      </div>

      {/* KPI stats */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <div className="flex items-center justify-between text-muted-foreground [&_svg]:size-4">
              <span className="text-xs font-medium">{s.label}</span>
              {s.icon}
            </div>
            {isLoading && data.length === 0 ? (
              <Skeleton className="mt-3 h-7 w-20" />
            ) : (
              <div className="mt-2 text-xl font-semibold tabular-nums tracking-tight">
                {s.value}
              </div>
            )}
          </Card>
        ))}
      </div>

      {/* Glue tank */}
      <Card className="p-4">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium">Glue tank</span>
          <span className="text-muted-foreground tabular-nums">
            {Math.max(0, remainingGlue).toFixed(2)} L of {totalGlueCapacity} L
            remaining
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              "h-full rounded-full transition-all",
              glueUsedPct > 85 ? "bg-destructive" : "bg-primary"
            )}
            style={{ width: `${100 - glueUsedPct}%` }}
          />
        </div>
      </Card>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard
          title={getPeriodTitle("Operation time")}
          description="Minutes of robot operation"
          empty={operationTimeChartData.length === 0}
        >
          <BarChart data={operationTimeChartData}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="date" {...AXIS} />
            <YAxis {...AXIS} width={40} />
            <Tooltip
              {...TOOLTIP}
              formatter={(value: number) => [
                `${value.toFixed(2)} min`,
                "Operation time",
              ]}
            />
            <Bar dataKey="minutes" fill={C.blue} radius={[4, 4, 0, 0]} maxBarSize={48} />
          </BarChart>
        </ChartCard>

        <ChartCard
          title={getPeriodTitle("Glue usage")}
          description="Litres of glue sprayed"
          empty={glueUsageChartData.length === 0}
        >
          <BarChart data={glueUsageChartData}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="date" {...AXIS} />
            <YAxis {...AXIS} width={40} />
            <Tooltip
              {...TOOLTIP}
              formatter={(value: number) => [`${value.toFixed(2)} L`, "Glue used"]}
            />
            <Bar dataKey="glueUsed" fill={C.teal} radius={[4, 4, 0, 0]} maxBarSize={48} />
          </BarChart>
        </ChartCard>

        <ChartCard
          title={getPeriodTitle("Efficiency")}
          description="Estimated efficiency, %"
          empty={efficiencyData.length === 0}
        >
          <LineChart data={efficiencyData}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="date" {...AXIS} />
            <YAxis domain={[60, 100]} {...AXIS} width={40} />
            <Tooltip
              {...TOOLTIP}
              formatter={(value: number) => [`${value}%`, "Efficiency"]}
            />
            <Line
              type="monotone"
              dataKey="efficiency"
              stroke={C.green}
              strokeWidth={2}
              dot={{ r: 3, strokeWidth: 0, fill: C.green }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ChartCard>

        <ChartCard
          title="Glue per piece"
          description="Average litres used per piece"
          empty={avgGlueData.length === 0}
        >
          <LineChart data={avgGlueData}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="period" {...AXIS} />
            <YAxis domain={["auto", "auto"]} {...AXIS} width={40} />
            <Tooltip
              {...TOOLTIP}
              formatter={(value: number) => [
                `${value.toFixed(2)} L`,
                "Avg glue / piece",
              ]}
            />
            <Line
              type="monotone"
              dataKey="avgGluePerPiece"
              stroke={C.amber}
              strokeWidth={2}
              dot={{ r: 3, strokeWidth: 0, fill: C.amber }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ChartCard>
      </div>

      {/* Recent activity */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Recent activity</CardTitle>
          <CardDescription>The last four completed operations</CardDescription>
        </CardHeader>
        <CardContent>
          {sortedData.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No operations recorded yet.
            </p>
          ) : (
            <ol className="relative space-y-4 border-l pl-6">
              {sortedData
                .slice(-4)
                .reverse()
                .map((item) => {
                  const operationTime = (
                    (new Date(item.endDate).getTime() -
                      new Date(item.startDate).getTime()) /
                    (1000 * 60)
                  ).toFixed(1);
                  return (
                    <li key={item.id} className="relative">
                      <span className="absolute -left-[31px] top-0.5 flex size-4 items-center justify-center rounded-full border-2 border-background bg-primary" />
                      <div className="text-sm">
                        <span className="font-medium">Operation #{item.id}</span>
                        <span className="text-muted-foreground">
                          {" "}
                          · {(item.quantityGlueUsed ?? 0).toFixed(2)} L of glue
                          over {operationTime} min
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(item.createdAt).toLocaleString()}
                      </div>
                    </li>
                  );
                })}
            </ol>
          )}
        </CardContent>
      </Card>

      {/* Report dialog */}
      <Report
        open={showReportModal}
        onClose={() => setShowReportModal(false)}
        kpiData={sortedData}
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

// --- Chart styling shared by every chart on this tab ---
const C = {
  teal: "#0d9488",
  blue: "#2563eb",
  green: "#16a34a",
  amber: "#d97706",
};
const GRID = "#e4e4e7";
const AXIS = {
  tickLine: false,
  axisLine: false,
  tick: { fontSize: 12, fill: "#71717a" },
  tickMargin: 8,
} as const;
const TOOLTIP = {
  cursor: { fill: "rgba(0,0,0,0.04)" },
  contentStyle: {
    borderRadius: 8,
    border: "1px solid #e4e4e7",
    boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
    fontSize: 12,
  },
  labelStyle: { fontWeight: 600, marginBottom: 4 },
};

function ChartCard({
  title,
  description,
  empty,
  children,
}: {
  title: string;
  description: string;
  empty?: boolean;
  children: React.ReactElement;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="h-72 pt-2">
        {empty ? (
          <div className="flex h-full items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
            No data for this period
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {children}
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

export default KpiDashboard;
