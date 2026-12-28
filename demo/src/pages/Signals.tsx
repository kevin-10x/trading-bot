import { useEffect, useState } from "react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { useWorkspace } from "@/providers/workspace";
import SignalCard, { type SignalItem } from "@/components/SignalCard";
import { SUPPORTED_SYMBOLS, type MarketType } from "@/lib/symbols";
import { evaluateRiskGuardrails } from "@/lib/risk";
import { datedFilename, exportCsv } from "@/lib/export";
import {
  Signal,
  RefreshCw,
  Filter,
  Download,
  Play,
  Square,
  Trash2,
  AlertTriangle,
  Clock,
} from "lucide-react";

const TIMEFRAMES = ["15m", "1h", "4h", "1d"] as const;
const SCAN_INTERVALS = [
  { label: "30s", value: 30000 },
  { label: "60s", value: 60000 },
  { label: "120s", value: 120000 },
] as const;

export default function Signals() {
  const utils = trpc.useUtils();
  const {
    settings,
    recentSignals,
    recordSignals,
    clearRecentSignals,
    addNotification,
    openAlertDrawer,
  } = useWorkspace();

  const [activeView, setActiveView] = useState<"live" | "recent">("live");
  const [selectedMarket, setSelectedMarket] = useState<MarketType>("crypto");
  const [timeframe, setTimeframe] = useState<(typeof TIMEFRAMES)[number]>("1h");
  const [minConfidence, setMinConfidence] = useState(settings.minConfidence);
  const [scanInterval, setScanInterval] = useState<number>(30000);
  const [tradingSymbol, setTradingSymbol] = useState<string | null>(null);
  const [pendingOverride, setPendingOverride] = useState<{
    signal: SignalItem;
    warnings: string[];
  } | null>(null);

  useEffect(() => {
    setMinConfidence(settings.minConfidence);
  }, [settings.minConfidence]);

  const signalsQuery = trpc.signals.scan.useQuery(
    { market: selectedMarket, timeframe, minConfidence },
    { refetchInterval: scanInterval }
  );

  const scannerStatusQuery = trpc.signals.scannerStatus.useQuery(undefined, {
    refetchInterval: 10000,
  });

  const portfolioQuery = trpc.trades.portfolio.useQuery({
    userId: "default",
    autoCloseOnLevels: settings.autoCloseOnLevels,
  });
  const historyQuery = trpc.trades.history.useQuery({ userId: "default" });
  const aiQuery = trpc.ai.featureImportance.useQuery();

  const startScannerMutation = trpc.signals.startScanner.useMutation({
    onSuccess: (res) => {
      scannerStatusQuery.refetch();
      toast.success(
        `Auto-scanner started for ${res.symbols} ${selectedMarket} symbols`
      );
      addNotification({
        category: "signal",
        title: "Auto-scanner started",
        message: `Scanning ${res.symbols} ${selectedMarket} pairs every ${
          scanInterval / 1000
        }s.`,
        link: "/signals",
      });
    },
    onError: (err) => {
      toast.error(`Failed to start scanner: ${err.message}`);
    },
  });

  const stopScannerMutation = trpc.signals.stopScanner.useMutation({
    onSuccess: () => {
      scannerStatusQuery.refetch();
      toast.info("Auto-scanner stopped");
    },
    onError: (err) => {
      toast.error(`Failed to stop scanner: ${err.message}`);
    },
  });

  const openTradeMutation = trpc.trades.open.useMutation({
    onSuccess: (position) => {
      setTradingSymbol(null);
      setPendingOverride(null);
      utils.trades.portfolio.invalidate();
      utils.trades.history.invalidate();
      if (!position) {
        toast.error("Trade could not be opened due to sizing constraints.");
        return;
      }
      toast.success(
        `Opened ${position.type} ${position.symbol} @ $${position.entryPrice.toLocaleString()}`
      );
      addNotification({
        category: "trade_event",
        title: `Paper trade opened: ${position.symbol}`,
        message: `${position.type} qty ${position.quantity.toFixed(4)} @ $${position.entryPrice.toLocaleString()} (SL $${position.stopLoss.toLocaleString()} / TP $${position.takeProfit.toLocaleString()})`,
        link: "/portfolio",
      });
    },
    onError: (err) => {
      setTradingSymbol(null);
      toast.error(`Paper trade failed: ${err.message}`);
    },
  });

  const signals = signalsQuery.data || [];

  // Record non-empty scan results into localStorage history
  useEffect(() => {
    if (signals.length === 0) return;
    const now = new Date().toISOString();
    recordSignals(
      signals.map((s) => ({
        symbol: s.symbol,
        market: selectedMarket,
        timeframe,
        signal: s.signal,
        confidence: s.confidence,
        entryPrice: s.entryPrice,
        stopLoss: s.stopLoss,
        takeProfit: s.takeProfit,
        riskReward: s.riskReward,
        reasons: s.reasons,
        timestamp: now,
      }))
    );
  }, [signals, selectedMarket, timeframe, recordSignals]);

  const executeTrade = (
    signal: SignalItem,
    market: MarketType,
    bypassGuardrails = false
  ) => {
    if (signal.signal === "HOLD") return;

    const portfolio = portfolioQuery.data;
    const closedTrades = historyQuery.data || [];

    if (!bypassGuardrails && portfolio) {
      const check = evaluateRiskGuardrails({
        settings,
        openPositionsCount: portfolio.openPositions.length,
        closedTrades,
        balance: portfolio.balance,
        riskPercent: settings.riskPerTrade,
        signalConfidence: signal.confidence,
      });

      if (!check.allowed) {
        setPendingOverride({ signal, warnings: check.warnings });
        addNotification({
          category: "risk_warning",
          title: `Risk guardrail warning: ${signal.symbol}`,
          message: check.warnings[0],
          link: "/signals",
        });
        toast.warning("Risk guardrail check triggered", {
          description: check.warnings[0],
        });
        return;
      }
    }

    setTradingSymbol(signal.symbol);
    openTradeMutation.mutate({
      userId: "default",
      symbol: signal.symbol,
      market,
      signal: signal.signal,
      entryPrice: signal.entryPrice,
      stopLoss: signal.stopLoss,
      takeProfit: signal.takeProfit,
      riskPercent: settings.riskPerTrade,
    });
  };

  const handleSetAlert = (signal: SignalItem, market: MarketType) => {
    openAlertDrawer({
      tab: "alerts",
      prefill: {
        symbol: signal.symbol,
        market,
        targetPrice: signal.entryPrice,
      },
    });
  };

  const handleExportCsv = () => {
    const rows =
      activeView === "live"
        ? signals.map((s) => [
            s.symbol,
            selectedMarket,
            timeframe,
            s.signal,
            s.confidence.toFixed(1),
            s.entryPrice,
            s.stopLoss,
            s.takeProfit,
            s.riskReward,
            s.reasons[0] || "",
            new Date().toISOString(),
          ])
        : recentSignals.map((s) => [
            s.symbol,
            s.market,
            s.timeframe,
            s.signal,
            s.confidence.toFixed(1),
            s.entryPrice,
            s.stopLoss,
            s.takeProfit,
            s.riskReward,
            s.reasons[0] || "",
            s.timestamp,
          ]);

    if (rows.length === 0) {
      toast.info("No signals available to export");
      return;
    }

    exportCsv(
      [
        "Symbol",
        "Market",
        "Timeframe",
        "Signal",
        "Confidence%",
        "Entry",
        "StopLoss",
        "TakeProfit",
        "RiskReward",
        "Reason",
        "Timestamp",
      ],
      rows,
      datedFilename(
        activeView === "live" ? `signals-${selectedMarket}` : "recent-signals",
        "csv"
      )
    );
    toast.success(`Exported ${rows.length} signals to CSV`);
  };

  const scannerActive = scannerStatusQuery.data?.active ?? false;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <Signal className="w-7 h-7 text-blue-400" />
            Trading Signals
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            Technical and ML ensemble signals with automated scanning and one-click execution
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-gray-700 text-sm text-gray-200 hover:bg-gray-800 whitespace-nowrap transition-colors"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => signalsQuery.refetch()}
            disabled={signalsQuery.isFetching}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg text-sm font-medium text-white whitespace-nowrap transition-colors"
          >
            <RefreshCw
              className={`w-4 h-4 ${signalsQuery.isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>
      </div>

      {/* Auto-Scanner Bar */}
      <div className="bg-[#111827] rounded-xl border border-gray-800 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Clock className="w-4 h-4 text-gray-400 shrink-0" />
          <div className="text-sm">
            <span className="text-gray-400">Auto-Scanner: </span>
            <span
              className={`font-semibold ${
                scannerActive ? "text-emerald-400" : "text-gray-300"
              }`}
            >
              {scannerActive ? "Active" : "Idle"}
            </span>
            <span className="text-gray-600 mx-2">·</span>
            <span className="text-gray-400 font-mono tabular-nums">
              {SUPPORTED_SYMBOLS[selectedMarket].length} {selectedMarket} symbols
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={scanInterval}
            onChange={(e) => setScanInterval(Number(e.target.value))}
            aria-label="Scan interval"
            className="bg-gray-900 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-200 font-mono focus:outline-none focus:border-blue-500"
          >
            {SCAN_INTERVALS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                Every {opt.label}
              </option>
            ))}
          </select>

          {scannerActive ? (
            <button
              type="button"
              onClick={() => stopScannerMutation.mutate()}
              disabled={stopScannerMutation.isPending}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-red-500/40 text-red-400 hover:bg-red-500/10 text-sm font-medium whitespace-nowrap transition-colors"
            >
              <Square className="w-3.5 h-3.5" />
              Stop Scanner
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                startScannerMutation.mutate({
                  symbols: SUPPORTED_SYMBOLS[selectedMarket].map((symbol) => ({
                    symbol,
                    market: selectedMarket,
                  })),
                  interval: scanInterval,
                })
              }
              disabled={startScannerMutation.isPending}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 text-sm font-medium whitespace-nowrap transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              Start Scanner
            </button>
          )}
        </div>
      </div>

      {/* Guardrail Override Banner */}
      {pendingOverride && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-amber-300">
                Risk guardrail triggered for {pendingOverride.signal.signal}{" "}
                {pendingOverride.signal.symbol}
              </p>
              <ul className="text-amber-200/80 text-xs space-y-0.5 list-disc list-inside">
                {pendingOverride.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPendingOverride(null)}
              className="px-3 py-1.5 rounded-lg border border-gray-700 text-xs text-gray-300 hover:bg-gray-800 whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() =>
                executeTrade(pendingOverride.signal, selectedMarket, true)
              }
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-medium text-white whitespace-nowrap"
            >
              Override & Execute
            </button>
          </div>
        </div>
      )}

      {/* View Switcher & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#111827] rounded-xl border border-gray-800 p-4">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveView("live")}
            className={`px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
              activeView === "live"
                ? "bg-blue-600 text-white"
                : "text-gray-400 hover:text-white hover:bg-gray-800"
            }`}
          >
            Simulation Scan ({signals.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveView("recent")}
            className={`px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
              activeView === "recent"
                ? "bg-blue-600 text-white"
                : "text-gray-400 hover:text-white hover:bg-gray-800"
            }`}
          >
            Recent History ({recentSignals.length})
          </button>
        </div>

        {activeView === "live" ? (
          <div className="flex items-center gap-3 flex-wrap">
            <Filter className="w-4 h-4 text-gray-500 shrink-0 hidden sm:block" />
            <div className="flex items-center gap-1 bg-gray-900 border border-gray-800 rounded-lg p-1">
              {(["crypto", "forex", "stocks", "commodities"] as const).map(
                (market) => (
                  <button
                    key={market}
                    type="button"
                    onClick={() => setSelectedMarket(market)}
                    className={`px-3 py-1 rounded text-xs font-medium capitalize whitespace-nowrap transition-colors ${
                      selectedMarket === market
                        ? "bg-blue-600 text-white"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    {market}
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-1 bg-gray-900 border border-gray-800 rounded-lg p-1">
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`px-2.5 py-1 rounded text-xs font-mono whitespace-nowrap transition-colors ${
                    timeframe === tf
                      ? "bg-gray-700 text-white"
                      : "text-gray-400 hover:text-white"
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-400 whitespace-nowrap">
                Min Conf:
              </span>
              <input
                type="range"
                min="50"
                max="95"
                value={minConfidence}
                onChange={(e) => setMinConfidence(parseInt(e.target.value, 10))}
                className="w-24 accent-blue-500"
              />
              <span className="text-xs text-white font-mono tabular-nums w-9">
                {minConfidence}%
              </span>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={recentSignals.length === 0}
            onClick={() => {
              clearRecentSignals();
              toast.info("Cleared recent signal log");
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-700 text-xs text-gray-300 hover:bg-gray-800 disabled:opacity-40 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Log
          </button>
        )}
      </div>

      {/* Live Scan Grid */}
      {activeView === "live" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {signalsQuery.isLoading ? (
            Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-44 bg-[#111827] rounded-lg border border-gray-800 animate-pulse"
              />
            ))
          ) : signalsQuery.isError ? (
            <div className="col-span-full text-center py-12 bg-[#111827] rounded-xl border border-red-900/50">
              <AlertTriangle className="w-10 h-10 text-red-400 mx-auto mb-3" />
              <p className="text-red-300 font-medium">
                Failed to load signals for {selectedMarket}
              </p>
              <p className="text-gray-500 text-sm mt-1">
                {signalsQuery.error.message}
              </p>
            </div>
          ) : signals.length > 0 ? (
            signals.map((signal) => (
              <SignalCard
                key={`${signal.symbol}-${timeframe}`}
                signal={signal}
                market={selectedMarket}
                timeframe={timeframe}
                isTrading={
                  openTradeMutation.isPending && tradingSymbol === signal.symbol
                }
                onPaperTrade={(s) => executeTrade(s, selectedMarket)}
                onSetAlert={(s) => handleSetAlert(s, selectedMarket)}
              />
            ))
          ) : (
            <div className="col-span-full text-center py-12 bg-[#111827] rounded-xl border border-gray-800">
              <Signal className="w-10 h-10 text-gray-600 mx-auto mb-3" />
              <p className="text-gray-300 font-medium">
                No signals met {minConfidence}% confidence on {selectedMarket} ({timeframe})
              </p>
              <p className="text-gray-500 text-sm mt-1">
                Lower the confidence threshold or switch timeframe to inspect more setups.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Recent Signal History */}
      {activeView === "recent" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {recentSignals.length > 0 ? (
            recentSignals.map((sig, idx) => (
              <SignalCard
                key={`${sig.symbol}-${sig.timeframe}-${sig.timestamp}-${idx}`}
                signal={sig}
                market={sig.market}
                timeframe={sig.timeframe}
                timestamp={sig.timestamp}
                isTrading={
                  openTradeMutation.isPending && tradingSymbol === sig.symbol
                }
                onPaperTrade={(s) => executeTrade(s, sig.market)}
                onSetAlert={(s) => handleSetAlert(s, sig.market)}
              />
            ))
          ) : (
            <div className="col-span-full text-center py-12 bg-[#111827] rounded-xl border border-gray-800">
              <Clock className="w-10 h-10 text-gray-600 mx-auto mb-3" />
              <p className="text-gray-300 font-medium">No signal history yet</p>
              <p className="text-gray-500 text-sm mt-1">
                Signals discovered during synthetic scans are saved here automatically.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Feature Importance */}
      {aiQuery.data && (
        <div className="bg-[#111827] rounded-xl border border-gray-800 p-6">
          <h3 className="text-base font-semibold text-white mb-4">
            Model Feature Weights
          </h3>
          <div className="space-y-3">
            {aiQuery.data.map((feature) => (
              <div key={feature.feature}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm text-gray-300">
                    {feature.feature}
                  </span>
                  <span className="text-sm text-gray-400 font-mono tabular-nums">
                    {(feature.importance * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full"
                    style={{ width: `${feature.importance * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
