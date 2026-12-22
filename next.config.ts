import path from "node:path";
import type { NextConfig } from "next";

// Base44 preview: Next chặn HMR/_next/* khi Origin không nằm trong allowedDevOrigins.
// Chỉ áp dụng khi chạy trong sandbox preview; production không đổi hành vi.
const previewDevOrigins =
  process.env.BASE44_PREVIEW_MODE === "1" && process.env.BASE44_PUBLIC_HOST_SUFFIX
    ? [`3000-${process.env.BASE44_PUBLIC_HOST_SUFFIX}`]
    : [];

const nextConfig: NextConfig = {
  output: process.env.NEXT_OUTPUT_STANDALONE === "1" ? "standalone" : undefined,
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["ws", "xlsx"],
  turbopack: {
    resolveAlias: {
      xlsx: "./src/lib/xlsx-contest-wrapper-v2.ts",
    },
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.alias = {
        ...(config.resolve.alias || {}),
        xlsx: path.resolve(process.cwd(), "src/lib/xlsx-contest-wrapper-v2.ts"),
      };
    }
    return config;
  },
  allowedDevOrigins: [
    "http://127.0.0.1:3099",
    "http://localhost:3099",
    "http://0.0.0.0:3099",
    "http://21.0.4.40:3099",
    "http://21.0.13.29:3000",
    "http://localhost:3000",
    ...previewDevOrigins,
  ],
};

export default nextConfig;
