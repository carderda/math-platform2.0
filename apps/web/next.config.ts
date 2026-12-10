import type { NextConfig } from "next";

const config: NextConfig = {
  // The engine, ink and classifier packages ship TypeScript source.
  transpilePackages: ["@mf/engine", "@mf/ink", "@mf/classifier"],
  reactStrictMode: true,
  // Next 16 writes an AGENTS.md on `next dev`; keep the repo free of generated files.
  agentRules: false,
};

export default config;
