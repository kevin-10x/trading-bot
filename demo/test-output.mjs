import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('./', import.meta.url));
const dist = path.join(root, 'dist');
const config = JSON.parse(await readFile(path.join(root, 'vercel.json'),'utf8'));
assert.equal(config.framework, 'vite');
assert.equal(config.outputDirectory, 'dist');
assert(!config.functions && !config.builds);
assert(!(await readdir(root)).includes('api'));
assert.deepEqual((await readdir(dist)).sort(), ['api-disabled.json','assets','health.json','index.html']);
assert.deepEqual(JSON.parse(await readFile(path.join(dist,'health.json'),'utf8')), {ok:true,simulationOnly:true,apiEnabled:false});
assert.match((await readFile(path.join(dist,'api-disabled.json'),'utf8')), /API disabled in public simulation demo/);
const api = config.routes.find(r=>r.status===403);
for (const route of ['/api','/api/trpc/ping','/api/trpc/trades.open','/api/mt5/webhook','/api/oauth/callback','/api/trpc/notifications.testEmail']) assert.match(route,new RegExp(api.src));
assert.equal(api.dest,'/api-disabled.json');
assert.match(config.routes[0].headers['Content-Security-Policy'],/connect-src 'none'/);
const files=await readdir(path.join(dist,'assets'));
assert(files.some(f=>f.endsWith('.js')));
for(const file of files){
  assert.match(file,/\.(js|css)$/);
  const body=await readFile(path.join(dist,'assets',file),'utf8');
  for(const x of ['api.binance.com','tradingview.com/tv.js','alphavantage.co','api.telegram.org','GROQ_API_KEY','MT5_WEBHOOK_SECRET','KIMI_AUTH_URL','SMTP_PASS','trades.open','fetchRequestHandler']) assert(!body.includes(x),`${x} found in public bundle`);
}
assert.match(await readFile(path.join(dist,'index.html'),'utf8'),/Simulation Demo/);
console.log('PASS standalone public output, no API directory/functions, simulated health, blocked API route policy, no private integration code');
