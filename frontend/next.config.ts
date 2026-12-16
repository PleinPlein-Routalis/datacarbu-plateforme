import type { NextConfig } from "next";
import { existsSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
if (existsSync(join(root, ".env"))) process.loadEnvFile(join(root, ".env"));
const api = `http://127.0.0.1:${process.env.BACKEND_PORT || 4000}`;

const config: NextConfig = {
  turbopack: { root },
  rewrites: async () => [{ source: "/api/:path*", destination: `${api}/api/:path*` }],
};
export default config;
