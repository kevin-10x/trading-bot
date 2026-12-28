import { SUPPORTED_SYMBOLS, findMarketForSymbol, type MarketType } from '@/lib/symbols';
export { SUPPORTED_SYMBOLS };
export interface OHLCV { timestamp:Date; open:number; high:number; low:number; close:number; volume:number }
const BASE:Record<string,number>={BTCUSDT:67250,ETHUSDT:3450,BNBUSDT:610,SOLUSDT:148,ADAUSDT:.44,XRPUSDT:.62,DOTUSDT:6.2,DOGEUSDT:.12,AVAXUSDT:33,LINKUSDT:15,EURUSD:1.08,GBPUSD:1.27,USDJPY:150,AUDUSD:.66,USDCAD:1.36,USDCHF:.89,NZDUSD:.61,EURGBP:.85,EURJPY:162,GBPJPY:191,AAPL:195,GOOGL:175,MSFT:420,AMZN:185,TSLA:180,META:505,NVDA:105,NFLX:670,AMD:160,INTC:29,GOLD:2350,SILVER:29,OIL:78,NATGAS:2.8,COPPER:4.4};
const INTERVAL:Record<string,number>={'1m':60000,'15m':900000,'1h':3600000,'4h':14400000,'1d':86400000};
const hash=(s:string)=>[...s].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7);
export function sampleCandles(symbol:string,market:MarketType=findMarketForSymbol(symbol),timeframe='1h',limit=100):OHLCV[]{
  const n=Math.min(500,Math.max(1,Math.floor(limit)||100));const base=BASE[symbol.toUpperCase()]??(market==='forex'?1.2:market==='crypto'?100:200);const seed=hash(symbol+timeframe)%100;const interval=INTERVAL[timeframe]??INTERVAL['1h'];const stamp=Date.UTC(2026,0,1);const rate=market==='forex'?.004:.02;
  const price=(i:number)=>base*(1+rate*(Math.sin(i*.17+seed)*.82+Math.cos(i*.67+seed)*.38+Math.sin(i*.043)*1.4));
  return Array.from({length:n},(_,idx)=>{const i=500-n+idx,open=price(i-1),close=price(i),pad=base*rate*(.13+.12*Math.abs(Math.sin(i+seed)));return {timestamp:new Date(stamp-(499-i)*interval),open,close,high:Math.max(open,close)+pad,low:Math.min(open,close)-pad,volume:100000+Math.floor(900000*Math.abs(Math.sin(i*.57+seed)))};});
}
export async function fetchMarketData(symbol:string,market:MarketType='crypto',timeframe='1h',limit=100){return sampleCandles(symbol,market,timeframe,limit);}
export async function getCurrentPrice(symbol:string,market:MarketType='crypto'){
 const d=sampleCandles(symbol,market,'1h',25),last=d.at(-1)!,first=d[0];return {price:last.close,change24h:100*(last.close-first.close)/first.close,volume24h:d.reduce((s,c)=>s+c.volume,0),source:'simulated' as const,isSimulated:true,updatedAt:last.timestamp.toISOString()};
}
export function getIntegrationStatus(){return [['market','Market quotes'],['ai','AI prediction'],['mt5','MetaTrader 5 bridge'],['email','Email alerts'],['telegram','Telegram alerts'],['db','Database'],['billing','Payments']].map(([id,label])=>({id,label,provider:'Disabled for public simulation',configured:false,mode:'missing' as const,envHint:'No external credentials configured'}));}
