import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { host: "127.0.0.1", port: 5183, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
  build: { target: "esnext" },
  test: { environment: "jsdom", include: ["src/**/*.test.{ts,tsx}"], css: { include: /fonts\.css/ } },
});
