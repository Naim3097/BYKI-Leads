import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Hide the floating dev-mode badge so it doesn't overlap the sidebar UI.
  devIndicators: false,
  // CORS for /api/leads is handled inside the route handler so we can
  // restrict it to the BYKI app origin only.
};

export default nextConfig;
