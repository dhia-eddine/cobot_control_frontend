import React, { useRef } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import html2canvas from "html2canvas";
import { Kpi } from "../../app/(pages)/cobots/[reference]/types";
import {
  BarChart,
  LineChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Bar,
  Line,
} from "recharts";

// Props for the Report component
interface ReportProps {
  open: boolean;
  onClose: () => void;
  kpiData: Kpi[];
  kpiSummary: any;
  startDate: string;
  endDate: string;
  onDateChange: (start: string, end: string) => void;
  cobotReference: string;
}

const Report: React.FC<ReportProps> = ({
  open,
  onClose,
  kpiData,
  kpiSummary,
  startDate,
  endDate,
  onDateChange,
  cobotReference,
}) => {
  // Create refs for the grid of charts
  const chartsRef = useRef<HTMLDivElement>(null);

  const sortByDate = (arr: { date: string }[]) =>
    arr
      .slice()
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  // Filter data by date range
  const filteredData = kpiData.filter((item) => {
    if (!startDate || !endDate) return true;
    const start = new Date(startDate);
    const end = new Date(endDate);
    const itemDate = new Date(item.startDate);
    return itemDate >= start && itemDate <= end;
  });

  // Prepare data for charts (reuse logic from KpiDashboard)
  const totalGlueUsed = filteredData.reduce(
    (sum, item) => sum + (item.quantityGlueUsed ?? 0),
    0
  );
  const totalOperatingTimeMinutes = filteredData.reduce((sum, item) => {
    const start = new Date(item.startDate);
    const end = new Date(item.endDate);
    return sum + (end.getTime() - start.getTime()) / (1000 * 60);
  }, 0);

  const formatTime = (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const mins = Math.floor(minutes % 60);
    const secs = Math.floor((minutes % 1) * 60);
    return `${hours.toString().padStart(2, "0")}:${mins
      .toString()
      .padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // Operation Time by Day
  const operationTimeByDay: Record<string, number> = {};
  filteredData.forEach((item) => {
    const date = new Date(item.startDate).toLocaleDateString();
    if (!operationTimeByDay[date]) operationTimeByDay[date] = 0;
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

  // Glue Usage by Day
  const glueUsageByDay: Record<string, number> = {};
  filteredData.forEach((item) => {
    const date = new Date(item.startDate).toLocaleDateString();
    if (!glueUsageByDay[date]) glueUsageByDay[date] = 0;
    glueUsageByDay[date] += item.quantityGlueUsed ?? 0;
  });
  const glueUsageChartData = Object.keys(glueUsageByDay).map((date) => ({
    date,
    glueUsed: glueUsageByDay[date],
  }));

  // Efficiency data
  const efficiencyData = filteredData.map((item) => {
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
    return {
      id: item.id,
      date: new Date(item.startDate).toLocaleDateString(),
      efficiency: Math.round(efficiency),
    };
  });

  // Avg Glue Used per Piece by day
  const avgGluePerPieceByDay: Record<string, { total: number; count: number }> =
    {};
  filteredData.forEach((item) => {
    const date = new Date(item.startDate).toLocaleDateString();
    if (!avgGluePerPieceByDay[date])
      avgGluePerPieceByDay[date] = { total: 0, count: 0 };
    avgGluePerPieceByDay[date].total += item.quantityGlueUsed ?? 0;
    avgGluePerPieceByDay[date].count += 1;
  });
  const avgGluePerPieceData = Object.keys(avgGluePerPieceByDay).map((date) => ({
    date,
    avgGluePerPiece:
      avgGluePerPieceByDay[date].count > 0
        ? avgGluePerPieceByDay[date].total / avgGluePerPieceByDay[date].count
        : 0,
  }));

  // PDF Download handler - all four charts on the same page (A4 portrait)
  const handleDownloadPdf = async () => {
    const pdf = new jsPDF("p", "mm", "a4"); // portrait A4
    pdf.text(`KPI Report for ${cobotReference}`, 14, 15);
    pdf.text(`Date Range: ${startDate || "All"} - ${endDate || "All"}`, 14, 22);
    pdf.text(`Generated at: ${new Date().toLocaleString()}`, 14, 29);

    // Summary Table
    autoTable(pdf, {
      head: [["Metric", "Value"]],
      body: [
        ["Total Pieces", filteredData.length],
        ["Total Glue Used (L)", totalGlueUsed.toFixed(2)],
        ["Total Operating Time", formatTime(totalOperatingTimeMinutes)],
        [
          "Total Flow of Spray (L/min)",
          (totalGlueUsed / (totalOperatingTimeMinutes || 1)).toFixed(2),
        ],
        [
          "Total Spraying Time",
          kpiSummary?.totalSprayingTime ||
            formatTime(
              filteredData.reduce((sum, item) => {
                // If sprayingTime is number of seconds
                if (
                  typeof item.sprayingTime === "number" &&
                  !isNaN(item.sprayingTime)
                ) {
                  return sum + item.sprayingTime / 60;
                }
                // If sprayingTime is a date string or object
                if (item.sprayingTime) {
                  const sprayDate = new Date(item.sprayingTime);
                  if (!isNaN(sprayDate.getTime())) {
                    const hours = sprayDate.getUTCHours();
                    const minutes = sprayDate.getUTCMinutes();
                    const seconds = sprayDate.getUTCSeconds();
                    return sum + hours * 60 + minutes + seconds / 60;
                  }
                }
                return sum;
              }, 0)
            ),
        ],
        [
          "Average Time Per Piece",
          formatTime(
            filteredData.length > 0
              ? totalOperatingTimeMinutes / filteredData.length
              : 0
          ),
        ],
      ],
      startY: 35,
      styles: { fontSize: 10 },
      theme: "striped",
    });

    // Charts grid rendering (all 4 on same page)
    if (chartsRef.current) {
      const canvas = await html2canvas(chartsRef.current, {
        backgroundColor: "#fff",
        scale: 2,
        useCORS: true,
        width: chartsRef.current.offsetWidth,
        height: chartsRef.current.offsetHeight,
      });
      const imgData = canvas.toDataURL("image/jpeg", 1.0);
      // Place image below the summary, sized to fit an A4 portrait page
      // A4: 210 x 297 mm, margins: 15 left/right, 120 px tall = ~50mm
      const pageWidth = pdf.internal.pageSize.getWidth() - 30;
      // Height should not exceed available space (after summary table), let's use about 120mm
      const pageHeight = 120;
      pdf.addImage(imgData, "JPEG", 15, 120, pageWidth, pageHeight);
    }

    pdf.addPage();
    // Entries Table
    autoTable(pdf, {
      head: [
        [
          "ID",
          "Start Date",
          "End Date",
          "Glue Used (L)",
          "Spraying Time",
          "Created At",
        ],
      ],
      body: filteredData.map((item) => [
        item.id,
        new Date(item.startDate).toLocaleString(),
        new Date(item.endDate).toLocaleString(),
        (item.quantityGlueUsed ?? 0).toFixed(2),
        item.sprayingTime
          ? typeof item.sprayingTime === "number"
            ? formatTime(item.sprayingTime / 60)
            : new Date(item.sprayingTime).toLocaleTimeString()
          : "--",
        new Date(item.createdAt).toLocaleString(),
      ]),
      startY: 20,
      styles: { fontSize: 9 },
      headStyles: { fillColor: [20, 184, 166] },
      alternateRowStyles: { fillColor: [238, 238, 238] },
      margin: { top: 20 },
      theme: "striped",
    });

    pdf.save(
      `KPI_Report_${cobotReference}_${startDate || "start"}_${
        endDate || "end"
      }.pdf`
    );
  };

  const sortedOperationTimeChartData = sortByDate(operationTimeChartData);
  const sortedGlueUsageChartData = sortByDate(glueUsageChartData);
  const sortedEfficiencyData = sortByDate(efficiencyData);
  const sortedAvgGluePerPieceData = sortByDate(avgGluePerPieceData);

  if (!open) return null;

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 bg-black bg-opacity-40">
      <div className="bg-white rounded-lg shadow-lg w-full max-w-5xl p-2 sm:p-6 relative overflow-y-auto max-h-[95vh]">
        <button
          className="absolute top-3 right-3 text-gray-500 hover:text-gray-700 text-2xl"
          onClick={onClose}
          title="Close"
        >
          &times;
        </button>
        <h2 className="text-xl font-semibold mb-4">Download KPI Report</h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:space-x-4 mb-4">
          <div>
            <label className="block text-sm mb-1">Start Date:</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => onDateChange(e.target.value, endDate)}
              className="border rounded px-2 py-1 w-full"
            />
          </div>
          <div>
            <label className="block text-sm mb-1">End Date:</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => onDateChange(startDate, e.target.value)}
              className="border rounded px-2 py-1 w-full"
            />
          </div>
          <button
            onClick={handleDownloadPdf}
            className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600 ml-auto w-full sm:w-auto mt-2 sm:mt-0"
          >
            Download PDF
          </button>
        </div>
        {/* Chart area - responsive and grid for 4 charts, for both UI and PDF */}
        <div
          ref={chartsRef}
          className="w-full grid grid-cols-1 md:grid-cols-2 gap-6"
          style={{
            // Ensures it fits well for both screen and PDF snapshot (A4)
            minHeight: 500,
            padding: 8,
          }}
        >
          <div className="flex flex-col items-center bg-gray-50 p-4 rounded shadow min-w-[220px] w-full">
            <div className="font-medium text-gray-700 mb-2">
              Operation Time by Day
            </div>
            <div style={{ width: "100%", minHeight: 200, height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sortedOperationTimeChartData}>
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
          <div className="flex flex-col items-center bg-gray-50 p-4 rounded shadow min-w-[220px] w-full">
            <div className="font-medium text-gray-700 mb-2">
              Glue Usage by Day
            </div>
            <div style={{ width: "100%", minHeight: 200, height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sortedGlueUsageChartData}>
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
                  <Bar dataKey="glueUsed" name="Glue Used (L)" fill="#14b8a6" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="flex flex-col items-center bg-gray-50 p-4 rounded shadow min-w-[220px] w-full">
            <div className="font-medium text-gray-700 mb-2">
              Efficiency Metrics
            </div>
            <div style={{ width: "100%", minHeight: 200, height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={sortedEfficiencyData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis
                    domain={[60, 100]}
                    label={{
                      value: "Efficiency %",
                      angle: -90,
                      position: "insideLeft",
                    }}
                  />
                  <Tooltip
                    formatter={(value: number) => [`${value}%`, "Efficiency"]}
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
          <div className="flex flex-col items-center bg-gray-50 p-4 rounded shadow min-w-[220px] w-full">
            <div className="font-medium text-gray-700 mb-2">
              Avg Glue Used per Piece (L)
            </div>
            <div style={{ width: "100%", minHeight: 200, height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={sortedAvgGluePerPieceData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis
                    label={{
                      value: "Avg Glue (L)",
                      angle: -90,
                      position: "insideLeft",
                    }}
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
          </div>
        </div>
      </div>
    </div>
  );
};

export default Report;
