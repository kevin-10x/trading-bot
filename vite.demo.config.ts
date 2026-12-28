import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Independent public demo: never load the private app or its env files.
export default defineConfig({
  root: path.resolve(import.meta.dirname, "demo"),
  publicDir: false,
  envDir: path.resolve(import.meta.dirname, "demo"),
  envPrefix: "DEMO_PUBLIC_",
  plugins: [react()],
  resolve:{alias:{"@":path.resolve(import.meta.dirname,"demo/src")}},
  build: { outDir: path.resolve(import.meta.dirname, ".vercel/output/static"), emptyOutDir: true, sourcemap: false, cssMinify:"esbuild" },
});
