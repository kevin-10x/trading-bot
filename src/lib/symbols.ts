export type MarketType = "crypto" | "forex" | "stocks" | "commodities";

export const SUPPORTED_SYMBOLS: Record<MarketType, string[]> = {
  crypto: [
    "BTCUSDT",
    "ETHUSDT",
    "BNBUSDT",
    "SOLUSDT",
    "ADAUSDT",
    "XRPUSDT",
    "DOTUSDT",
    "DOGEUSDT",
    "AVAXUSDT",
    "LINKUSDT",
  ],
  forex: [
    "EURUSD",
    "GBPUSD",
    "USDJPY",
    "AUDUSD",
    "USDCAD",
    "USDCHF",
    "NZDUSD",
    "EURGBP",
    "EURJPY",
    "GBPJPY",
  ],
  stocks: [
    "AAPL",
    "GOOGL",
    "MSFT",
    "AMZN",
    "TSLA",
    "META",
    "NVDA",
    "NFLX",
    "AMD",
    "INTC",
  ],
  commodities: ["GOLD", "SILVER", "OIL", "NATGAS", "COPPER"],
};

export interface SymbolEntry {
  symbol: string;
  market: MarketType;
}

export const ALL_SYMBOLS: SymbolEntry[] = (
  Object.entries(SUPPORTED_SYMBOLS) as [MarketType, string[]][]
).flatMap(([market, symbols]) => symbols.map((symbol) => ({ symbol, market })));

export function findMarketForSymbol(symbol: string): MarketType {
  const upper = symbol.toUpperCase();
  const match = ALL_SYMBOLS.find((item) => item.symbol === upper);
  return match?.market ?? "crypto";
}

export function formatPrice(price: number, market?: MarketType): string {
  if (!Number.isFinite(price)) return "0.00";
  if (market === "forex") return price.toFixed(4);
  if (price >= 1000) {
    return price.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  if (price >= 1) {
    return price.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });
  }
  return price.toFixed(4);
}
