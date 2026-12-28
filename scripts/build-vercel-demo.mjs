import { mkdir, writeFile, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
const output = new URL("../.vercel/output/", import.meta.url);
await rm(output, { recursive: true, force: true });
const result = spawnSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--config", "vite.demo.config.ts"], { stdio: "inherit" });
if (result.status !== 0) process.exit(result.status || 1);
await mkdir(new URL("static/", output), { recursive: true });
await writeFile(new URL("static/api-disabled.json", output), JSON.stringify({ error: "API disabled in public simulation demo" }));
await writeFile(new URL("static/health.json", output), JSON.stringify({ ok: true, simulationOnly: true, apiEnabled: false }));
await writeFile(new URL("config.json", output), JSON.stringify({ version: 3, routes: [
  { src: "/(.*)", headers: { "Content-Security-Policy": "default-src 'self'; connect-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" }, continue: true },
  { src: "/api(?:/.*)?$", dest: "/api-disabled.json", status: 403, headers: { "Cache-Control": "no-store" } },
  { handle: "filesystem" },
  { src: "/(?:dashboard|signals|portfolio|backtest|settings|subscription|mt5|login)/?$", dest: "/index.html" }
] }, null, 2));
