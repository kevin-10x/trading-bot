import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { Activity, BarChart3, ChartNoAxesCombined, Eye, LockKeyhole, ShieldCheck, Wallet } from "lucide-react";
import { SUPPORTED_SYMBOLS, formatPrice, type MarketType } from "../src/lib/symbols";
import "./style.css";

const MARKETS: MarketType[] = ["crypto", "forex", "stocks", "commodities"];
const PERIODS = ["1h", "4h", "1d"] as const;
const BASE: Record<MarketType, number> = { crypto: 45000, forex: 1.12, stocks: 180, commodities: 2100 };
// Fictional data: no network, signals, brokerage APIs, or executable orders.
function series(symbol: string, market: MarketType, period: string) {
  const seed = [...symbol + period].reduce((n, ch) => n + ch.charCodeAt(0), 0);
  const base = BASE[market] * (0.85 + (seed % 47) / 100);
  return Array.from({ length: 48 }, (_, i) => base * (1 + i * .0006 + Math.sin(i * .39 + seed) * .022 + Math.cos(i * 1.19 + seed) * .009));
}
function Demo() {
  const [market, setMarket] = useState<MarketType>("crypto");
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>("1h");
  const values = series(symbol, market, period);
  const first = values[0], last = values.at(-1)!;
  const pct = (last-first)/first*100;
  const low = Math.min(...values), high = Math.max(...values);
  const points = values.map((v,i)=>`${20+i*760/(values.length-1)},${245-200*(v-low)/(high-low)}`).join(" ");
  const mean = values.reduce((sum,n)=>sum+n,0)/values.length;
  return <div className="shell">
    <aside><div className="brand"><ChartNoAxesCombined size={28}/><div>AI Trading<span>Platform</span></div></div><div className="nav active"><BarChart3 size={19}/> Dashboard</div><div className="nav"><Wallet size={19}/> Sample portfolio</div><div className="nav disabled"><LockKeyhole size={19}/> Live trading locked</div><div className="aside-note"><ShieldCheck size={21}/><strong>Public preview</strong><p>Read-only. No account or broker connection.</p></div></aside>
    <main><header><div><div className="eyebrow">MARKET INTELLIGENCE / DEMO</div><h1>Trading dashboard</h1><p>Explore the interface with fictional market data.</p></div><div className="badge"><Eye size={17}/> Simulation only</div></header>
    <section className="warning" role="status"><ShieldCheck size={22}/><div><strong>Simulation only · fictional prices</strong><p>No real-time feed, trading signal, advice, order execution, payment, sign-in or provider integration is available in this public demo.</p></div></section>
    <div className="controls"><div className="markets" aria-label="Market">{MARKETS.map(m=><button key={m} className={m===market?"selected":""} onClick={()=>{setMarket(m);setSymbol(SUPPORTED_SYMBOLS[m][0]);}}>{m}</button>)}</div><label>Example asset <select value={symbol} onChange={e=>setSymbol(e.target.value)}>{SUPPORTED_SYMBOLS[market].map(s=><option key={s}>{s}</option>)}</select></label></div>
    <section className="stats"><article><Activity/><label>Fictional price</label><h2>{formatPrice(last,market)}</h2><small>{pct>=0?"+":""}{pct.toFixed(2)}% sample movement</small></article><article><BarChart3/><label>Sample range</label><h2>{formatPrice(low,market)}</h2><small>High {formatPrice(high,market)}</small></article><article><Wallet/><label>Example balance</label><h2>$10,000.00</h2><small>Not real funds</small></article></section>
    <section className="chart card"><div className="card-head"><div><h2>{symbol} · Example price chart</h2><p>Generated illustration, not historical or live market data</p></div><div className="markets periods" aria-label="Illustration period">{PERIODS.map(p=><button key={p} className={p===period?"selected":""} onClick={()=>setPeriod(p)}>{p}</button>)}</div></div><svg viewBox="0 0 800 275" role="img" aria-label={`Fictional ${symbol} price-series illustration`}><defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#38bdf8" stopOpacity=".24"/><stop offset="100%" stopColor="#38bdf8" stopOpacity="0"/></linearGradient></defs>{[45,95,145,195,245].map(y=><line key={y} x1="20" x2="780" y1={y} y2={y} stroke="#1e293b"/>)}<polygon points={`20,260 ${points} 780,260`} fill="url(#fade)"/><polyline points={points} fill="none" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/><circle cx="780" cy={245-200*(last-low)/(high-low)} r="5" fill="#38bdf8"/></svg></section>
    <section className="bottom"><div className="card"><h2>Sample metrics</h2><p>Computed from this fictional chart.</p><dl><div><dt>Average</dt><dd>{formatPrice(mean,market)}</dd></div><div><dt>Observations</dt><dd>{values.length}</dd></div><div><dt>Data source</dt><dd>Local simulation</dd></div></dl></div><div className="card"><h2>Private features unavailable</h2><p>Live market connections, AI predictions, trade execution, MetaTrader, alerts, backtesting, authentication and subscriptions are disabled in this public preview.</p><div className="locked"><LockKeyhole size={18}/> No transactions or user data collected</div></div></section><footer>AI Trading Platform · Public interface demo · Not investment advice.</footer></main></div>;
}
createRoot(document.getElementById("root")!).render(<React.StrictMode><Demo/></React.StrictMode>);
