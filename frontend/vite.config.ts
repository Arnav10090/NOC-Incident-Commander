// ABOUTME: Vite build configuration with Tailwind CSS and backend API proxy.
// ABOUTME: Proxies /api and /ws to the backend — uses API_URL env var in Docker, localhost outside.

import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

const apiTarget = process.env.API_URL || "http://localhost:8000";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      "/api": {
        target: apiTarget,
        changeOrigin: true,
      },
      "/ws": {
        target: apiTarget.replace("http", "ws"),
        ws: true,
      },
    },
  },
});
