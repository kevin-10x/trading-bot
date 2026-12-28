import {
  TrendingUp,
  TrendingDown,
  Minus,
  Bell,
  Play,
  Loader2,
} from "lucide-react";
import { formatPrice, type MarketType } from "@/lib/symbols";

export interface SignalItem {
  symbol: string;
  signal: "BUY" | "SELL" | "HOLD";
  confidence: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  riskReward: string;
  reasons: string[];
}

interface SignalCardProps {
  signal: SignalItem;
  market?: MarketType;
  timeframe?: string;
  timestamp?: string;
  onPaperTrade?: (signal: SignalItem) => void;
  onSetAlert?: (signal: SignalItem) => void;
  isTrading?: boolean;
}

export default function SignalCard({
  signal,
  market = "crypto",
  timeframe,
  timestamp,
  onPaperTrade,
  onSetAlert,
  isTrading = false,
}: SignalCardProps) {
  const signalTextColor =
    signal.signal === "BUY"
      ? "text-emerald-400"
      : signal.signal === "SELL"
      ? "text-red-400"
      : "text-amber-400";

  const accentBorder =
    signal.signal === "BUY"
      ? "border-l-emerald-500/70"
      : signal.signal === "SELL"
      ? "border-l-red-500/70"
      : "border-l-amber-500/60";

  const SignalIcon =
    signal.signal === "BUY"
      ? TrendingUp
      : signal.signal === "SELL"
      ? TrendingDown
      : Minus;

  const isActionable = signal.signal === "BUY" || signal.signal === "SELL";

  return (
    <div
      className={`bg-[#111827] rounded-lg p-4 border border-gray-800 border-l-2 ${accentBorder} hover:border-gray-700 transition-colors flex flex-col justify-between gap-3`}
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm">
              <span className={`font-semibold ${signalTextColor}`}>
                {signal.signal}
              </span>
              <span className="text-gray-600">·</span>
              <span className="font-semibold text-white truncate">
                {signal.symbol}
              </span>
            </div>
            {(timeframe || timestamp) && (
              <p className="text-[11px] text-gray-500 mt-0.5 font-mono tabular-nums">
                {market.toUpperCase()}
                {timeframe ? ` · ${timeframe}` : ""}
                {timestamp
                  ? ` · ${new Date(timestamp).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}`
                  : ""}
              </p>
            )}
          </div>
          <SignalIcon className={`w-4 h-4 shrink-0 ${signalTextColor}`} />
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs border-t border-gray-800/80 pt-2.5">
          <div>
            <span className="text-gray-500 block">Confidence</span>
            <p className="text-white font-semibold font-mono tabular-nums mt-0.5">
              {signal.confidence.toFixed(1)}%
            </p>
          </div>
          <div>
            <span className="text-gray-500 block">Risk / Reward</span>
            <p className="text-white font-semibold font-mono tabular-nums mt-0.5">
              {signal.riskReward}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums border-t border-gray-800/80 pt-2.5">
          <div>
            <span className="text-gray-500 font-sans block">Entry</span>
            <span className="text-gray-200">
              ${formatPrice(signal.entryPrice, market)}
            </span>
          </div>
          <div>
            <span className="text-gray-500 font-sans block">Take Profit</span>
            <span className="text-emerald-400">
              ${formatPrice(signal.takeProfit, market)}
            </span>
          </div>
          <div>
            <span className="text-gray-500 font-sans block">Stop Loss</span>
            <span className="text-red-400">
              ${formatPrice(signal.stopLoss, market)}
            </span>
          </div>
        </div>

        {signal.reasons.length > 0 && (
          <p className="text-xs text-gray-400 leading-relaxed line-clamp-2 border-t border-gray-800/80 pt-2">
            {signal.reasons[0]}
          </p>
        )}
      </div>

      {(onPaperTrade || onSetAlert) && (
        <div className="flex items-center gap-2 pt-2 border-t border-gray-800">
          {onPaperTrade && (
            <button
              type="button"
              disabled={!isActionable || isTrading}
              onClick={() => onPaperTrade(signal)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                !isActionable
                  ? "bg-gray-800/60 text-gray-500 cursor-not-allowed"
                  : signal.signal === "BUY"
                  ? "bg-emerald-600/90 hover:bg-emerald-500 text-white"
                  : "bg-red-600/90 hover:bg-red-500 text-white"
              }`}
            >
              {isTrading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3 h-3" />
              )}
              {isActionable ? "Paper Trade" : "Hold Only"}
            </button>
          )}
          {onSetAlert && (
            <button
              type="button"
              onClick={() => onSetAlert(signal)}
              title="Set price alert at entry"
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap border border-gray-700 text-gray-300 hover:text-white hover:bg-gray-800 transition-colors"
            >
              <Bell className="w-3.5 h-3.5" />
              Alert
            </button>
          )}
        </div>
      )}
    </div>
  );
}
