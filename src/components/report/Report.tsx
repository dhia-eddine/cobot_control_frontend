import React, { useRef } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import html2canvas from "html2canvas";
import { Kpi } from "../../app/(pages)/cobots/[reference]/types";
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
  const reportRef = useRef<HTMLDivElement>(null);

  // Filter data by date range
  const filteredData = kpiData.filter((item) => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const itemDate = new Date(item.startDate);
    return itemDate >= start && itemDate <= end;
  });

  // Prepare data for charts (reuse some logic from KpiDashboard)
  const totalGlueUsed = filteredData.reduce(
    (sum, item) => sum + item.quantityGlueUsed,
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
    glueUsageByDay[date] += item.quantityGlueUsed;
  });
  const glueUsageChartData = Object.keys(glueUsageByDay).map((date) => ({
    date,
    glueUsed: glueUsageByDay[date],
  }));

  // Glue Pie chart
  const totalGlueCapacity = 20;
  const remainingGlue = totalGlueCapacity - totalGlueUsed;
  const glueStatusData = [
    { name: "Used", value: totalGlueUsed, color: "#14b8a6" },
    { name: "Remaining", value: Math.max(0, remainingGlue), color: "#e2e8f0" },
  ];

  // Efficiency data
  const efficiencyData = filteredData.map((item, index) => {
    const start = new Date(item.startDate);
    const end = new Date(item.endDate);
    const operationTimeMin = (end.getTime() - start.getTime()) / (1000 * 60);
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

  // PDF Download handler
  const handleDownloadPdf = async () => {
    const pdf = new jsPDF("p", "mm", "a4");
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
                const sprayDate = new Date(item.sprayingTime);
                const hours = sprayDate.getUTCHours();
                const minutes = sprayDate.getUTCMinutes();
                const seconds = sprayDate.getUTCSeconds();
                return sum + hours * 60 + minutes + seconds / 60;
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

    // Render and include charts as images
    if (reportRef.current) {
      // Get the charts container
      const chartsNode = reportRef.current;
      const canvas = await html2canvas(chartsNode, {
        backgroundColor: "#fff",
        scale: 2,
        useCORS: true,
      });
      const imgData = canvas.toDataURL("image/jpeg", 1.0);
      pdf.addPage();
      pdf.text("Charts", 14, 20);
      pdf.addImage(
        imgData,
        "JPEG",
        15,
        25,
        pdf.internal.pageSize.getWidth() - 30,
        120
      );
    }

    // Table for all entries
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
        item.quantityGlueUsed.toFixed(2),
        new Date(item.sprayingTime).toLocaleTimeString(),
        new Date(item.createdAt).toLocaleString(),
      ]),
      startY: pdf.internal.pages.length === 2 ? undefined : 150,
      styles: { fontSize: 9 },
      headStyles: { fillColor: [20, 184, 166] },
      alternateRowStyles: { fillColor: [238, 238, 238] },
      margin: { top: pdf.internal.pages.length === 2 ? 140 : 150 },
      theme: "striped",
    });

    pdf.save(
      `KPI_Report_${cobotReference}_${startDate || "start"}_${
        endDate || "end"
      }.pdf`
    );
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 bg-black bg-opacity-40">
      <div className="bg-white rounded-lg shadow-lg w-full max-w-4xl p-6 relative">
        <button
          className="absolute top-3 right-3 text-gray-500 hover:text-gray-700"
          onClick={onClose}
        >
          &times;
        </button>
        <h2 className="text-xl font-semibold mb-4">Download KPI Report</h2>
        <div className="flex space-x-4 mb-4">
          <div>
            <label className="block text-sm mb-1">Start Date:</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => onDateChange(e.target.value, endDate)}
              className="border rounded px-2 py-1"
            />
          </div>
          <div>
            <label className="block text-sm mb-1">End Date:</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => onDateChange(startDate, e.target.value)}
              className="border rounded px-2 py-1"
            />
          </div>
          <button
            onClick={handleDownloadPdf}
            className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600 ml-auto"
          >
            Download PDF
          </button>
        </div>
        <div ref={reportRef} className="bg-white p-4 rounded">
          {/* Chart snapshots for PDF (hidden in UI, visible for canvas) */}
          <div className="grid grid-cols-2 gap-6 w-full">
            <div>
              <div className="font-medium text-gray-700 mb-2">
                Operation Time by Day
              </div>
              <div style={{ width: "100%", height: 180 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={operationTimeChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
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
            <div>
              <div className="font-medium text-gray-700 mb-2">
                Glue Usage by Day
              </div>
              <div style={{ width: "100%", height: 180 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={glueUsageChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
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
            <div>
              <div className="font-medium text-gray-700 mb-2">
                Efficiency Metrics
              </div>
              <div style={{ width: "100%", height: 180 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={efficiencyData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis domain={[60, 100]} />
                    <Tooltip />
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
            <div>
              <div className="font-medium text-gray-700 mb-2">Glue Status</div>
              <div style={{ width: "100%", height: 180 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={glueStatusData}
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={70}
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
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Report;
