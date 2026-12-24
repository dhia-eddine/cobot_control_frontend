import type { NextConfig } from "next";
import path from "path";

const projectRoot = path.join(__dirname);

const nextConfig: NextConfig = {
  allowedDevOrigins: ["*"], // allow any origin during development
  turbopack: {
    root: projectRoot,
  },
  outputFileTracingRoot: projectRoot,
  // Every corner of the window has a control in it: the badge would lie on top of Stop
  devIndicators: false,
  async redirects() {
    return [
      {
        source: "/",
        destination: "/cobots", // or the sign-in page, see SessionGuard
        permanent: false,
      },
      // Was a page of its own; the robots page shows the same now
      { source: "/KpiMonitoring", destination: "/cobots", permanent: false },
    ];
  },
};

export default nextConfig;
