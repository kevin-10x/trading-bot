import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import { trpc } from "@/providers/trpc";
import { useWorkspace, type SavedBacktestRun } from "@/providers/workspace";
import { Button } from "@/components/ui/button";
import {
  ALL_SYMBOLS,
  findMarketForSymbol,
  formatPrice,
  type MarketType,
} from "@/lib/symbols";
import { datedFilename, exportCsv } from "@/lib/export";
import {
  History,
  Play,
  BarChart3,
  TrendingUp,
  Target,
  Shield,
  Award,
  Download,
  Trash2,
  ArrowUpDown,
  AlertTriangle,
  Loader2,
} from "lucide-react";

type StrategyId = "ai" | "rsi" | "macd" | "ema_cross";
type TimeframeId = "15m" | "1h" | "4h" | "1d";
type TradeSortKey = "entryIndex" | "profit" | "profitPercent" | "exitReason";

interface BacktestParams {
  symbol: string;
  market: MarketType;
  strategy: StrategyId;
  timeframe: TimeframeId;
  initialBalance: number;
  riskPerTrade: number;
  minConfidence: number;
}

const STRATEGIES: Array<{ id: StrategyId; name: string; description: string }> = [
  { id: "ai", name: "AI Ensemble", description: "Regression + Technical Ensemble" },
  { id: "rsi", name: "RSI Strategy", description: "Mean reversion with RSI" },
  { id: "macd", name: "MACD Strategy", description: "Trend following with MACD" },
  { id: "ema_cross", name: "EMA Crossover", description: "Moving average crossover" },
];

const TIMEFRAMES: TimeframeId[] = ["15m", "1h", "4h", "1d"];

export default function Backtest() {
  const {
    settings,
    backtestHistory,
    saveBacktestRun,
    removeBacktestRun,
    clearBacktestHistory,
  } = useWorkspace();

  const [draft, setDraft] = useState<BacktestParams>({
    symbol: "BTCUSDT",
    market: "crypto",
    strategy: "ai",
    timeframe: "1h",
    initialBalance: 10000,
    riskPerTrade: settings.riskPerTrade,
    minConfidence: settings.minConfidence,
  });

  const [submitted, setSubmitted] = useState<BacktestParams | null>(null);
  const [runSeq, setRunSeq] = useState(0);
  const savedSeqRef = useRef(0);

  const [tradeSortKey, setTradeSortKey] = useState<TradeSortKey>("entryIndex");
  const [tradeSortDir, setTradeSortDir] = useState<"asc" | "desc">("asc");

  const backtestQuery = trpc.backtest.run.useQuery(
    submitted ?? {
      symbol: "BTCUSDT",
      market: "crypto",
      strategy: "ai",
      timeframe: "1h",
      initialBalance: 10000,
      riskPerTrade: 2,
      minConfidence: 80,
    },
    { enabled: submitted !== null }
  );

  const compareQuery = trpc.backtest.compare.useQuery(
    {
      symbol: submitted?.symbol ?? "BTCUSDT",
      market: submitted?.market ?? "crypto",
      timeframe: submitted?.timeframe ?? "1h",
    },
    { enabled: submitted !== null }
  );

  const result = backtestQuery.data;

  // Save completed backtest run once per execution
  useEffect(() => {
    if (
      !result ||
      !submitted ||
      backtestQuery.isFetching ||
      runSeq === 0 ||
      savedSeqRef.current === runSeq
    ) {
      return;
    }
    savedSeqRef.current = runSeq;
    saveBacktestRun({
      symbol: submitted.symbol,
      market: submitted.market,
      strategy: submitted.strategy,
      timeframe: submitted.timeframe,
      initialBalance: submitted.initialBalance,
      riskPerTrade: submitted.riskPerTrade,
      minConfidence: submitted.minConfidence,
      totalReturn: result.totalReturn,
      winRate: result.winRate,
      sharpeRatio: result.sharpeRatio,
      maxDrawdownPercent: result.maxDrawdownPercent,
      profitFactor: result.profitFactor,
      totalTrades: result.totalTrades,
    });
    toast.success(
      `Backtest complete: ${submitted.symbol} (${result.totalReturn >= 0 ? "+" : ""}${result.totalReturn.toFixed(2)}%)`
    );
  }, [result, submitted, backtestQuery.isFetching, runSeq, saveBacktestRun]);

  const handleRunBacktest = () => {
    const cleanSymbol = draft.symbol.trim().toUpperCase();
    if (!cleanSymbol) {
      toast.error("Please enter a valid symbol.");
      return;
    }
    const cleanBalance = Number.isFinite(draft.initialBalance) && draft.initialBalance > 0
      ? draft.initialBalance
      : 10000;
    const cleanRisk = Math.min(20, Math.max(0.25, Number(draft.riskPerTrade) || 2));
    const cleanConf = Math.min(95, Math.max(50, Number(draft.minConfidence) || 80));

    const nextParams: BacktestParams = {
      ...draft,
      symbol: cleanSymbol,
      initialBalance: cleanBalance,
      riskPerTrade: cleanRisk,
      minConfidence: cleanConf,
    };

    const sameAsPrevious =
      submitted !== null &&
      JSON.stringify(submitted) === JSON.stringify(nextParams);

    setDraft(nextParams);
    setSubmitted(nextParams);
    setRunSeq((n) => n + 1);

    if (sameAsPrevious) {
      backtestQuery.refetch();
      compareQuery.refetch();
    }
  };

  const handleSymbolChange = (val: string) => {
    const upper = val.toUpperCase();
    const detected = findMarketForSymbol(upper);
    setDraft((prev) => ({
      ...prev,
      symbol: upper,
      market: detected ?? prev.market,
    }));
  };

  const loadSavedRun = (run: SavedBacktestRun) => {
    setDraft({
      symbol: run.symbol,
      market: run.market,
      strategy: run.strategy,
      timeframe: (TIMEFRAMES.includes(run.timeframe as TimeframeId)
        ? run.timeframe
        : "1h") as TimeframeId,
      initialBalance: run.initialBalance,
      riskPerTrade: run.riskPerTrade,
      minConfidence: run.minConfidence,
    });
    toast.info(`Loaded ${run.symbol} (${run.strategy.toUpperCase()}) settings`);
  };

  const chartData = useMemo(() => {
    if (!result) return [];
    let peak = result.initialBalance || 10000;
    return result.equityCurve.map((pt, idx) => {
      if (pt.equity > peak) peak = pt.equity;
      const drawdownPct = peak > 0 ? -((peak - pt.equity) / peak) * 100 : 0;
      const d = new Date(pt.date);
      return {
        label: Number.isNaN(d.getTime())
          ? `#${idx + 1}`
          : d.toLocaleDateString([], { month: "short", day: "numeric" }),
        equity: Number(pt.equity.toFixed(2)),
        drawdown: Number(drawdownPct.toFixed(2)),
      };
    });
  }, [result]);

  const sortedTrades = useMemo(() => {
    if (!result) return [];
    const copy = [...result.trades];
    copy.sort((a, b) => {
      let cmp = 0;
      if (tradeSortKey === "entryIndex") cmp = a.entryIndex - b.entryIndex;
      else if (tradeSortKey === "profit") cmp = a.profit - b.profit;
      else if (tradeSortKey === "profitPercent")
        cmp = a.profitPercent - b.profitPercent;
      else cmp = a.exitReason.localeCompare(b.exitReason);
      return tradeSortDir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [result, tradeSortKey, tradeSortDir]);

  const toggleTradeSort = (key: TradeSortKey) => {
    if (tradeSortKey === key) {
      setTradeSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setTradeSortKey(key);
      setTradeSortDir(key === "entryIndex" ? "asc" : "desc");
    }
  };

  const handleExportTradesCsv = () => {
    if (!result || !submitted || result.trades.length === 0) {
      toast.info("No backtest trades to export");
      return;
    }
    exportCsv(
      [
        "EntryBar",
        "ExitBar",
        "Side",
        "EntryPrice",
        "ExitPrice",
        "ExitReason",
        "ProfitUSD",
        "ReturnPct",
      ],
      result.trades.map((t) => [
        t.entryIndex,
        t.exitIndex,
        t.type,
        t.entryPrice,
        t.exitPrice,
        t.exitReason,
        t.profit.toFixed(2),
        t.profitPercent.toFixed(2),
      ]),
      datedFilename(
        `backtest-${submitted.symbol}-${submitted.strategy}`,
        "csv"
      )
    );
    toast.success(`Exported ${result.trades.length} backtest trades`);
  };

  const bestReturn = useMemo(() => {
    const valid = (compareQuery.data || []).filter(
      (i: any) => typeof i.totalReturn === "number"
    );
    return valid.length > 0
      ? Math.max(...valid.map((i: any) => i.totalReturn))
      : null;
  }, [compareQuery.data]);

  const bestSharpe = useMemo(() => {
    const valid = (compareQuery.data || []).filter(
      (i: any) => typeof i.sharpeRatio === "number"
    );
    return valid.length > 0
      ? Math.max(...valid.map((i: any) => i.sharpeRatio))
      : null;
  }, [compareQuery.data]);

  const isRunning = backtestQuery.isFetching;
  const activeMarket = submitted?.market ?? draft.market;
  const positiveReturn = (result?.totalReturn ?? 0) >= 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <History className="w-7 h-7 text-blue-400" />
            Backtest Engine
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            Simulate technical and ensemble strategies across historical OHLCV bars
          </p>
        </div>

        {result && result.trades.length > 0 && (
          <button
            type="button"
            onClick={handleExportTradesCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-gray-700 text-sm text-gray-200 hover:bg-gray-800 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export Trades CSV
          </button>
        )}
      </div>

      {/* Configuration */}
      <div className="bg-[#111827] rounded-xl border border-gray-800 p-5 space-y-4">
        <h2 className="text-base font-semibold text-white">
          Backtest Configuration
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs text-gray-400 mb-1.5">Symbol</label>
            <input
              type="text"
              list="backtest-symbols"
              value={draft.symbol}
              onChange={(e) => handleSymbolChange(e.target.value)}
              placeholder="BTCUSDT"
              className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-blue-500"
            />
            <datalist id="backtest-symbols">
              {ALL_SYMBOLS.map((s) => (
                <option key={`${s.market}:${s.symbol}`} value={s.symbol}>
                  {s.market}
                </option>
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1.5">Market</label>
            <select
              value={draft.market}
              onChange={(e) =>
                setDraft((p) => ({ ...p, market: e.target.value as MarketType }))
              }
              className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            >
              <option value="crypto">Crypto</option>
              <option value="forex">Forex</option>
              <option value="stocks">Stocks</option>
              <option value="commodities">Commodities</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1.5">
              Timeframe
            </label>
            <select
              value={draft.timeframe}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  timeframe: e.target.value as TimeframeId,
                }))
              }
              className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-blue-500"
            >
              {TIMEFRAMES.map((tf) => (
                <option key={tf} value={tf}>
                  {tf}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1.5">
              Strategy
            </label>
            <select
              value={draft.strategy}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  strategy: e.target.value as StrategyId,
                }))
              }
              className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            >
              {STRATEGIES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1.5">
              Initial Balance ($)
            </label>
            <input
              type="number"
              min="100"
              step="100"
              value={draft.initialBalance}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  initialBalance: Number(e.target.value),
                }))
              }
              className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1.5">
              Risk Per Trade (%)
            </label>
            <input
              type="number"
              min="0.25"
              max="20"
              step="0.25"
              value={draft.riskPerTrade}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  riskPerTrade: Number(e.target.value),
                }))
              }
              className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1.5">
              Min Confidence ({draft.minConfidence}%)
            </label>
            <input
              type="range"
              min="50"
              max="95"
              value={draft.minConfidence}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  minConfidence: Number(e.target.value),
                }))
              }
              className="w-full accent-blue-500 mt-2.5"
            />
          </div>

          <div className="flex items-end">
            <Button
              onClick={handleRunBacktest}
              disabled={isRunning}
              className="w-full bg-blue-600 hover:bg-blue-500 whitespace-nowrap"
            >
              {isRunning ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Play className="w-4 h-4 mr-2" />
              )}
              {isRunning ? "Running..." : "Run Backtest"}
            </Button>
          </div>
        </div>
      </div>

      {/* Strategy Quick Select */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {STRATEGIES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setDraft((p) => ({ ...p, strategy: s.id }))}
            className={`p-3.5 rounded-lg border text-left transition-colors ${
              draft.strategy === s.id
                ? "border-blue-500 bg-blue-500/10"
                : "border-gray-800 bg-[#111827] hover:border-gray-700"
            }`}
          >
            <h4 className="text-sm font-semibold text-white">{s.name}</h4>
            <p className="text-xs text-gray-400 mt-0.5">{s.description}</p>
          </button>
        ))}
      </div>

      {/* Error State */}
      {backtestQuery.isError && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-center gap-3 text-sm text-red-300">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>Backtest failed: {backtestQuery.error.message}</span>
        </div>
      )}

      {/* Results */}
      {result && submitted && (
        <>
          {/* Performance Metrics */}
          <div className="bg-[#111827] rounded-xl border border-gray-800 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
              <h3 className="text-base font-semibold text-white">
                {submitted.symbol} ·{" "}
                {STRATEGIES.find((s) => s.id === submitted.strategy)?.name}
              </h3>
              <p className="text-xs text-gray-400 font-mono tabular-nums">
                {submitted.timeframe} · Start $
                {result.initialBalance.toLocaleString()} · Final $
                {result.finalBalance.toLocaleString(undefined, {
                  maximumFractionDigits: 2,
                })}
              </p>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <ResultCard
                label="Total Return"
                value={`${result.totalReturn >= 0 ? "+" : ""}${result.totalReturn.toFixed(2)}%`}
                icon={<TrendingUp className="w-4 h-4" />}
                color={positiveReturn ? "text-emerald-400" : "text-red-400"}
              />
              <ResultCard
                label="Win Rate"
                value={`${result.winRate.toFixed(1)}%`}
                icon={<Target className="w-4 h-4" />}
                color="text-blue-400"
              />
              <ResultCard
                label="Total Trades"
                value={result.totalTrades.toString()}
                icon={<BarChart3 className="w-4 h-4" />}
                color="text-gray-200"
              />
              <ResultCard
                label="Sharpe Ratio"
                value={result.sharpeRatio.toFixed(2)}
                icon={<Award className="w-4 h-4" />}
                color="text-amber-400"
              />
              <ResultCard
                label="Max Drawdown"
                value={`-${result.maxDrawdownPercent.toFixed(2)}%`}
                icon={<Shield className="w-4 h-4" />}
                color="text-red-400"
              />
              <ResultCard
                label="Profit Factor"
                value={result.profitFactor.toFixed(2)}
                icon={<TrendingUp className="w-4 h-4" />}
                color="text-emerald-400"
              />
              <ResultCard
                label="Avg Win"
                value={`$${result.avgWin.toFixed(2)}`}
                icon={<TrendingUp className="w-4 h-4" />}
                color="text-emerald-400"
              />
              <ResultCard
                label="Avg Loss"
                value={`$${result.avgLoss.toFixed(2)}`}
                icon={<TrendingUp className="w-4 h-4" />}
                color="text-red-400"
              />
            </div>
          </div>

          {/* Equity & Drawdown Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[#111827] rounded-xl border border-gray-800 p-5">
              <h3 className="text-base font-semibold text-white mb-3">
                Equity Curve
              </h3>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartData}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="btEqFill" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="5%"
                          stopColor={positiveReturn ? "#10b981" : "#ef4444"}
                          stopOpacity={0.28}
                        />
                        <stop
                          offset="95%"
                          stopColor={positiveReturn ? "#10b981" : "#ef4444"}
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#1f2937" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: "#6b7280", fontSize: 11 }}
                      axisLine={{ stroke: "#374151" }}
                      tickLine={false}
                      minTickGap={28}
                    />
                    <YAxis
                      domain={["auto", "auto"]}
                      tick={{ fill: "#6b7280", fontSize: 11 }}
                      axisLine={{ stroke: "#374151" }}
                      tickLine={false}
                      tickFormatter={(v: number) => `$${v.toLocaleString()}`}
                      width={72}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        border: "1px solid #374151",
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                      formatter={(value: number) => [
                        `$${Number(value).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}`,
                        "Equity",
                      ]}
                    />
                    <ReferenceLine
                      y={result.initialBalance}
                      stroke="#4b5563"
                      strokeDasharray="4 4"
                    />
                    <Area
                      type="monotone"
                      dataKey="equity"
                      stroke={positiveReturn ? "#10b981" : "#ef4444"}
                      strokeWidth={2}
                      fill="url(#btEqFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-[#111827] rounded-xl border border-gray-800 p-5">
              <h3 className="text-base font-semibold text-white mb-3">
                Drawdown (%)
              </h3>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartData}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="btDdFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#ef4444" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#ef4444" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#1f2937" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: "#6b7280", fontSize: 11 }}
                      axisLine={{ stroke: "#374151" }}
                      tickLine={false}
                      minTickGap={28}
                    />
                    <YAxis
                      domain={["dataMin", 0]}
                      tick={{ fill: "#6b7280", fontSize: 11 }}
                      axisLine={{ stroke: "#374151" }}
                      tickLine={false}
                      tickFormatter={(v: number) => `${v.toFixed(1)}%`}
                      width={60}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        border: "1px solid #374151",
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                      formatter={(value: number) => [
                        `${Number(value).toFixed(2)}%`,
                        "Drawdown",
                      ]}
                    />
                    <ReferenceLine y={0} stroke="#4b5563" />
                    <Area
                      type="monotone"
                      dataKey="drawdown"
                      stroke="#ef4444"
                      strokeWidth={1.75}
                      fill="url(#btDdFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Strategy Comparison */}
          {compareQuery.data && (
            <div className="bg-[#111827] rounded-xl border border-gray-800 p-5">
              <h3 className="text-base font-semibold text-white mb-4">
                Strategy Comparison ({submitted.symbol} · {submitted.timeframe})
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-800 text-xs text-gray-400">
                      <th className="text-left py-2.5 px-3 font-medium">
                        Strategy
                      </th>
                      <th className="text-right py-2.5 px-3 font-medium">
                        Return
                      </th>
                      <th className="text-right py-2.5 px-3 font-medium">
                        Win Rate
                      </th>
                      <th className="text-right py-2.5 px-3 font-medium">
                        Trades
                      </th>
                      <th className="text-right py-2.5 px-3 font-medium">
                        Max DD
                      </th>
                      <th className="text-right py-2.5 px-3 font-medium">
                        Sharpe
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800/70">
                    {compareQuery.data.map((item: any) => {
                      const isBestRet =
                        bestReturn !== null && item.totalReturn === bestReturn;
                      const isBestSharpe =
                        bestSharpe !== null && item.sharpeRatio === bestSharpe;
                      return (
                        <tr
                          key={item.strategy}
                          className={`hover:bg-gray-800/30 ${
                            item.strategy === submitted.strategy
                              ? "bg-blue-500/5"
                              : ""
                          }`}
                        >
                          <td className="py-2.5 px-3 text-white font-medium">
                            {STRATEGIES.find((s) => s.id === item.strategy)
                              ?.name || item.strategy}
                            {isBestRet && (
                              <span className="ml-2 text-[11px] text-emerald-400 font-normal">
                                · Top Return
                              </span>
                            )}
                          </td>
                          {item.error ? (
                            <td
                              colSpan={5}
                              className="py-2.5 px-3 text-right text-xs text-red-400"
                            >
                              {item.error}
                            </td>
                          ) : (
                            <>
                              <td
                                className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                                  item.totalReturn >= 0
                                    ? "text-emerald-400"
                                    : "text-red-400"
                                } ${isBestRet ? "font-semibold" : ""}`}
                              >
                                {item.totalReturn >= 0 ? "+" : ""}
                                {item.totalReturn?.toFixed(2)}%
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-blue-400">
                                {item.winRate?.toFixed(1)}%
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-gray-300">
                                {item.totalTrades}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-400">
                                -{item.maxDrawdownPercent?.toFixed(2)}%
                              </td>
                              <td
                                className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                                  isBestSharpe
                                    ? "text-amber-300 font-semibold"
                                    : "text-amber-400"
                                }`}
                              >
                                {item.sharpeRatio?.toFixed(2)}
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Trade Log */}
          <div className="bg-[#111827] rounded-xl border border-gray-800 p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="text-base font-semibold text-white">
                Trade Log ({result.trades.length})
              </h3>
            </div>
            {result.trades.length === 0 ? (
              <p className="text-sm text-gray-500 py-6 text-center">
                No trades were executed with the current parameters.
              </p>
            ) : (
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-[#111827]">
                    <tr className="border-b border-gray-800 text-xs text-gray-400">
                      <th className="text-left py-2.5 px-3 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleTradeSort("entryIndex")}
                          className="inline-flex items-center gap-1 hover:text-white"
                        >
                          Bars <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-left py-2.5 px-3 font-medium">Side</th>
                      <th className="text-right py-2.5 px-3 font-medium">
                        Entry
                      </th>
                      <th className="text-right py-2.5 px-3 font-medium">
                        Exit
                      </th>
                      <th className="text-left py-2.5 px-3 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleTradeSort("exitReason")}
                          className="inline-flex items-center gap-1 hover:text-white"
                        >
                          Exit Reason <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-right py-2.5 px-3 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleTradeSort("profit")}
                          className="inline-flex items-center gap-1 hover:text-white"
                        >
                          P&amp;L ($) <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-right py-2.5 px-3 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleTradeSort("profitPercent")}
                          className="inline-flex items-center gap-1 hover:text-white"
                        >
                          Return <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800/70">
                    {sortedTrades.map((t, idx) => {
                      const win = t.profit >= 0;
                      return (
                        <tr key={idx} className="hover:bg-gray-800/30">
                          <td className="py-2 px-3 font-mono tabular-nums text-xs text-gray-400 whitespace-nowrap">
                            #{t.entryIndex} → #{t.exitIndex}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span
                              className={`text-xs font-semibold ${
                                t.type === "LONG"
                                  ? "text-emerald-400"
                                  : "text-red-400"
                              }`}
                            >
                              {t.type}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-gray-300">
                            ${formatPrice(t.entryPrice, activeMarket)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-gray-300">
                            ${formatPrice(t.exitPrice, activeMarket)}
                          </td>
                          <td className="py-2 px-3 text-xs text-gray-400 uppercase">
                            {t.exitReason}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono tabular-nums font-medium ${
                              win ? "text-emerald-400" : "text-red-400"
                            }`}
                          >
                            {win ? "+" : ""}${t.profit.toFixed(2)}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono tabular-nums ${
                              win ? "text-emerald-400" : "text-red-400"
                            }`}
                          >
                            {t.profitPercent >= 0 ? "+" : ""}
                            {t.profitPercent.toFixed(2)}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Saved Runs History */}
      {backtestHistory.length > 0 && (
        <div className="bg-[#111827] rounded-xl border border-gray-800 p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-base font-semibold text-white">
              Recent Runs ({backtestHistory.length})
            </h3>
            <button
              type="button"
              onClick={() => {
                clearBacktestHistory();
                toast.info("Cleared saved backtest runs");
              }}
              className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-white"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-xs text-gray-400">
                  <th className="text-left py-2 px-3 font-medium">Run</th>
                  <th className="text-right py-2 px-3 font-medium">Return</th>
                  <th className="text-right py-2 px-3 font-medium">Win Rate</th>
                  <th className="text-right py-2 px-3 font-medium">Sharpe</th>
                  <th className="text-right py-2 px-3 font-medium">Max DD</th>
                  <th className="text-right py-2 px-3 font-medium">Trades</th>
                  <th className="text-right py-2 px-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/70">
                {backtestHistory.map((run) => (
                  <tr key={run.id} className="hover:bg-gray-800/30">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="text-white font-medium">
                        {run.symbol}
                      </span>
                      <span className="text-xs text-gray-500 ml-2 font-mono">
                        {run.strategy.toUpperCase()} · {run.timeframe} ·{" "}
                        {new Date(run.runAt).toLocaleDateString()}
                      </span>
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                        run.totalReturn >= 0
                          ? "text-emerald-400"
                          : "text-red-400"
                      }`}
                    >
                      {run.totalReturn >= 0 ? "+" : ""}
                      {run.totalReturn.toFixed(2)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-blue-400">
                      {run.winRate.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-400">
                      {run.sharpeRatio.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-400">
                      -{run.maxDrawdownPercent.toFixed(2)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-gray-300">
                      {run.totalTrades}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => loadSavedRun(run)}
                        className="text-xs text-blue-400 hover:text-blue-300 mr-3"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => removeBacktestRun(run.id)}
                        className="text-gray-500 hover:text-red-400 align-middle"
                        aria-label="Delete saved run"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function ResultCard({
  label,
  value,
  icon,
  color,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  color: string;
}) {
  return (
    <div className="bg-gray-900/60 rounded-lg p-3.5 border border-gray-800">
      <div className="flex items-center gap-1.5 mb-1.5 text-gray-400">
        <span className={color}>{icon}</span>
        <span className="text-xs">{label}</span>
      </div>
      <p className={`text-lg font-bold font-mono tabular-nums ${color}`}>
        {value}
      </p>
    </div>
  );
}
