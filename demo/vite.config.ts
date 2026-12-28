import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Standalone Vercel root. It imports no files or configuration from the private app.
export default defineConfig({
  envDir: import.meta.dirname,
  envPrefix: "DEMO_PUBLIC_",
  plugins: [react()],
  build: { outDir: "dist", emptyOutDir: true, sourcemap: false },
});
