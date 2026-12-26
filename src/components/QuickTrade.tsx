import { useEffect, useState } from "react";
import { AlertTriangle, Percent, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/providers/workspace";
import { evaluateRiskGuardrails } from "@/lib/risk";
import { formatPrice, type MarketType } from "@/lib/symbols";

interface QuickTradeProps {
  symbol: string;
  market: MarketType;
  price: number;
  prediction?: {
    signal: "BUY" | "SELL" | "HOLD";
    confidence?: number;
    entryPrice: number;
    stopLoss: number;
    takeProfit: number;
  } | null;
}

export default function QuickTrade({
  symbol,
  market,
  price,
  prediction,
}: QuickTradeProps) {
  const utils = trpc.useUtils();
  const { settings, addNotification } = useWorkspace();
  const [riskPercent, setRiskPercent] = useState(settings.riskPerTrade);
  const [useAiLevels, setUseAiLevels] = useState(true);
  const [overrideGuardrails, setOverrideGuardrails] = useState(false);

  useEffect(() => {
    setRiskPercent(settings.riskPerTrade);
  }, [settings.riskPerTrade]);

  const portfolioQuery = trpc.trades.portfolio.useQuery({
    userId: "default",
    autoCloseOnLevels: settings.autoCloseOnLevels,
  });
  const historyQuery = trpc.trades.history.useQuery({ userId: "default" });

  const openTrade = trpc.trades.open.useMutation({
    onSuccess: (position) => {
      if (!position) {
        toast.error("Could not open trade — invalid price or stop distance");
        return;
      }
      void utils.trades.portfolio.invalidate();
      void utils.trades.history.invalidate();
      setOverrideGuardrails(false);
      const summary = `${position.type} ${position.symbol} @ $${formatPrice(
        position.entryPrice,
        market
      )} (SL $${formatPrice(position.stopLoss, market)} · TP $${formatPrice(
        position.takeProfit,
        market
      )})`;
      toast.success("Paper trade opened", { description: summary });
      addNotification({
        category: "trade_event",
        title: `Opened ${position.type} ${position.symbol}`,
        message: summary,
        link: "/portfolio",
      });
    },
    onError: (err) => {
      toast.error("Trade failed", { description: err.message });
    },
  });

  const portfolio = portfolioQuery.data;
  const history = historyQuery.data ?? [];

  const guardrails = evaluateRiskGuardrails({
    settings,
    openPositionsCount: portfolio?.openPositions.length ?? 0,
    closedTrades: history,
    balance: portfolio?.balance ?? 10000,
    riskPercent,
  });

  const handleTrade = (signal: "BUY" | "SELL") => {
    if (!price) return;

    if (!guardrails.allowed && !overrideGuardrails) {
      toast.warning("Trade paused by risk guardrails", {
        description: guardrails.warnings[0],
      });
      return;
    }

    const canUseAi =
      useAiLevels &&
      prediction &&
      prediction.signal === signal &&
      prediction.stopLoss > 0 &&
      prediction.takeProfit > 0;

    const stopLoss = canUseAi
      ? prediction.stopLoss
      : signal === "BUY"
        ? price * 0.985
        : price * 1.015;
    const takeProfit = canUseAi
      ? prediction.takeProfit
      : signal === "BUY"
        ? price * 1.03
        : price * 0.97;

    openTrade.mutate({
      userId: "default",
      symbol,
      market,
      signal,
      entryPrice: price,
      stopLoss,
      takeProfit,
      riskPercent,
    });
  };

  return (
    <div className="bg-[#111827] rounded-xl border border-gray-800 p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-white flex items-center gap-2">
          <Wallet className="w-4 h-4 text-blue-400" />
          Paper Trading
        </h3>
        <span className="text-xs font-mono tabular-nums text-gray-500">
          {portfolio?.openPositions.length ?? 0}/{settings.maxOpenPositions} open
        </span>
      </div>

      {/* Portfolio Summary */}
      {portfolio && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 py-3 border-y border-gray-800">
          <div>
            <p className="text-[11px] text-gray-500">Balance</p>
            <p className="text-sm font-mono tabular-nums font-semibold text-white">
              ${portfolio.balance.toFixed(2)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-gray-500">Equity</p>
            <p className="text-sm font-mono tabular-nums font-semibold text-white">
              ${portfolio.equity.toFixed(2)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-gray-500">Total P&amp;L</p>
            <p
              className={`text-sm font-mono tabular-nums font-semibold ${
                portfolio.totalProfit >= 0 ? "text-green-400" : "text-red-400"
              }`}
            >
              {portfolio.totalProfit >= 0 ? "+" : ""}$
              {portfolio.totalProfit.toFixed(2)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-gray-500">Daily Loss Used</p>
            <p
              className={`text-sm font-mono tabular-nums font-semibold ${
                guardrails.dailyLossPercent >= settings.maxDailyLoss
                  ? "text-red-400"
                  : "text-gray-200"
              }`}
            >
              {guardrails.dailyLossPercent.toFixed(1)}% / {settings.maxDailyLoss}%
            </p>
          </div>
        </div>
      )}

      {/* Risk Slider */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs text-gray-400 flex items-center gap-1">
            <Percent className="w-3 h-3" />
            Risk per trade
          </span>
          <span className="text-xs font-mono tabular-nums text-white font-medium">
            {riskPercent.toFixed(1)}%
          </span>
        </div>
        <input
          type="range"
          min="0.5"
          max="10"
          step="0.5"
          value={riskPercent}
          onChange={(e) => setRiskPercent(parseFloat(e.target.value))}
          className="w-full h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
        />
        <div className="flex justify-between text-[11px] font-mono text-gray-500 mt-1">
          <span>0.5%</span>
          <span>Default {settings.riskPerTrade}%</span>
          <span>10%</span>
        </div>
      </div>

      {/* Risk Guardrails Notice */}
      {!guardrails.allowed && (
        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 space-y-2">
          <div className="flex items-start gap-2 text-xs text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              {guardrails.warnings.map((w, idx) => (
                <p key={idx}>{w}</p>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={overrideGuardrails}
              onChange={(e) => setOverrideGuardrails(e.target.checked)}
              className="rounded border-gray-600 accent-amber-500"
            />
            Override guardrail for this trade
          </label>
        </div>
      )}

      {/* Trade Buttons */}
      <div className="grid grid-cols-2 gap-3">
        <Button
          onClick={() => handleTrade("BUY")}
          disabled={
            !price ||
            openTrade.isPending ||
            (!guardrails.allowed && !overrideGuardrails)
          }
          className="bg-green-600 hover:bg-green-500 text-white py-5"
        >
          <TrendingUp className="w-4 h-4 mr-1.5" />
          Buy
        </Button>
        <Button
          onClick={() => handleTrade("SELL")}
          disabled={
            !price ||
            openTrade.isPending ||
            (!guardrails.allowed && !overrideGuardrails)
          }
          className="bg-red-600 hover:bg-red-500 text-white py-5"
        >
          <TrendingDown className="w-4 h-4 mr-1.5" />
          Sell
        </Button>
      </div>

      {/* Suggested Levels */}
      {prediction && prediction.signal !== "HOLD" && (
        <div className="pt-3 border-t border-gray-800 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs text-gray-400">
              AI Levels ({prediction.signal})
            </p>
            <label className="flex items-center gap-1.5 text-[11px] text-gray-400 cursor-pointer">
              <input
                type="checkbox"
                checked={useAiLevels}
                onChange={(e) => setUseAiLevels(e.target.checked)}
                className="rounded border-gray-600 accent-blue-500"
              />
              Apply SL/TP
            </label>
          </div>
          <div className="space-y-1 text-xs font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="text-gray-500 font-sans">Entry</span>
              <span className="text-white">
                ${formatPrice(prediction.entryPrice, market)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-green-500 font-sans">Take Profit</span>
              <span className="text-green-400">
                ${formatPrice(prediction.takeProfit, market)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-red-500 font-sans">Stop Loss</span>
              <span className="text-red-400">
                ${formatPrice(prediction.stopLoss, market)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
