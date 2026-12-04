import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // sharp는 네이티브 모듈이라 번들하지 않는다(S1 썸네일).
  serverExternalPackages: ["sharp"],
};

export default nextConfig;
