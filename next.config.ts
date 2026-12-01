import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: { agentUpgrade: "security" },
   allowedDevOrigins: ['192.168.1.68'],

};

export default nextConfig;
