import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = fileURLToPath(new URL("../.vercel/output/", import.meta.url));
const cfg = JSON.parse(await readFile(path.join(root,"config.json"),"utf8"));
assert.equal(cfg.version,3);
assert.deepEqual((await readdir(root)).sort(),["config.json","static"]);
const staticRoot = path.join(root,"static");
const health = JSON.parse(await readFile(path.join(staticRoot,"health.json"),"utf8"));
assert.deepEqual(health,{ok:true,simulationOnly:true,apiEnabled:false});
assert.equal(JSON.parse(await readFile(path.join(staticRoot,"api-disabled.json"),"utf8")).error, "API disabled in public simulation demo");
const api = cfg.routes.find(r=>r.status===403);
for(const p of ["/api","/api/trpc/ping","/api/trpc/trades.open","/api/mt5/webhook","/api/oauth/callback","/api/trpc/notifications.testEmail"]) assert.match(p,new RegExp(api.src));
assert.equal(api.dest,"/api-disabled.json");
assert.match(cfg.routes[0].headers["Content-Security-Policy"],/connect-src 'none'/);
const files = await readdir(path.join(staticRoot,"assets"));
assert(files.some(f=>f.endsWith(".js")));
for(const file of files) {
  const contents = await readFile(path.join(staticRoot,"assets",file),"utf8");
  for(const fragment of ["api.binance.com", "tradingview.com/tv.js", "alphavantage.co", "api.telegram.org", "GROQ_API_KEY", "MT5_WEBHOOK_SECRET", "KIMI_AUTH_URL", "SMTP_PASS", "trades.open", "fetchRequestHandler"]) assert(!contents.includes(fragment),`${fragment} found in public asset`);
}
assert.match(await readFile(path.join(staticRoot,"index.html"),"utf8"),/Simulation Demo/);
console.log("PASS public output: only static files, simulated health, API 403 policy, strict CSP, no private integration code");
