import type { NextConfig } from "next";
import path from "path";

const projectRoot = path.join(__dirname);

const nextConfig: NextConfig = {
  allowedDevOrigins: ["*"], // allow any origin during development
  turbopack: {
    root: projectRoot,
  },
  outputFileTracingRoot: projectRoot,
  // Keep the dev-only Next.js badge off the sidebar footer.
  devIndicators: {
    position: "bottom-right",
  },
  async redirects() {
    return [
      {
        source: "/",
        destination: "/signin",
        permanent: true,
      },
    ];
  },
  /* config options here */
};

export default nextConfig;
