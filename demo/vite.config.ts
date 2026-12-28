import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Standalone Vercel root. It imports no files or configuration from the private app.
export default defineConfig({
  envDir: import.meta.dirname,
  envPrefix: "DEMO_PUBLIC_",
  plugins: [react()],
  resolve:{alias:{"@":path.resolve(import.meta.dirname,"src")}},
  build: { outDir: "dist", emptyOutDir: true, sourcemap: false, cssMinify:"esbuild" },
});
