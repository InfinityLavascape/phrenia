import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: { include: ["src/**/*.test.ts"] },
  server: { port: 5173, proxy: { "/api": "http://localhost:8787", "/health": "http://localhost:8787" } },
});
