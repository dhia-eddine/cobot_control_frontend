import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "KPI Monitoring",
  description: "This is the KPI Monitoring page.",
};

export default function KpiMonitoringLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
