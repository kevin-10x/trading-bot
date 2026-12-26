import { useMemo, useState } from "react";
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
import { useWorkspace } from "@/providers/workspace";
import { Button } from "@/components/ui/button";
import { formatPrice, type MarketType } from "@/lib/symbols";
import { datedFilename, exportCsv } from "@/lib/export";
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  RotateCcw,
  History,
  Target,
  BarChart3,
  Pencil,
  Check,
  X,
  Download,
  RefreshCw,
  ArrowUpDown,
} from "lucide-react";

type HistorySortKey = "closedAt" | "profit" | "profitPercent" | "symbol";

export default function Portfolio() {
  const utils = trpc.useUtils();
  const { settings, addNotification } = useWorkspace();

  const [activeTab, setActiveTab] = useState<"positions" | "history">(
    "positions"
  );
  const [confirmReset, setConfirmReset] = useState(false);

  // History filter & sort state
  const [sideFilter, setSideFilter] = useState<"ALL" | "LONG" | "SHORT">("ALL");
  const [outcomeFilter, setOutcomeFilter] = useState<"ALL" | "WIN" | "LOSS">(
    "ALL"
  );
  const [sortKey, setSortKey] = useState<HistorySortKey>("closedAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const portfolioQuery = trpc.trades.portfolio.useQuery(
    {
      userId: "default",
      autoCloseOnLevels: settings.autoCloseOnLevels,
    },
    { refetchInterval: 30000 }
  );

  const historyQuery = trpc.trades.history.useQuery(
    { userId: "default" },
    { refetchInterval: 30000 }
  );

  const resetMutation = trpc.trades.reset.useMutation({
    onSuccess: () => {
      setConfirmReset(false);
      utils.trades.portfolio.invalidate();
      utils.trades.history.invalidate();
      toast.success("Portfolio reset to $10,000");
      addNotification({
        category: "trade_event",
        title: "Portfolio reset",
        message: "Paper trading balance reset to $10,000.00.",
        link: "/portfolio",
      });
    },
    onError: (err) => {
      toast.error(`Reset failed: ${err.message}`);
    },
  });

  const portfolio = portfolioQuery.data;
  const history = historyQuery.data || [];

  const equityData = useMemo(() => {
    const startBalance = 10000;
    const chronological = [...history].sort((a, b) => {
      const ta = a.closedAt ? new Date(a.closedAt).getTime() : 0;
      const tb = b.closedAt ? new Date(b.closedAt).getTime() : 0;
      return ta - tb;
    });

    let running = startBalance;
    const points: Array<{ label: string; equity: number; pnl: number }> = [
      { label: "Start", equity: startBalance, pnl: 0 },
    ];

    chronological.forEach((trade, idx) => {
      running += trade.profit || 0;
      points.push({
        label: trade.closedAt
          ? `${trade.symbol} #${idx + 1}`
          : `Trade #${idx + 1}`,
        equity: Number(running.toFixed(2)),
        pnl: Number((trade.profit || 0).toFixed(2)),
      });
    });

    if (portfolio) {
      points.push({
        label: "Now",
        equity: Number(portfolio.equity.toFixed(2)),
        pnl: Number((portfolio.equity - running).toFixed(2)),
      });
    }

    return points;
  }, [history, portfolio]);

  const filteredHistory = useMemo(() => {
    const rows = history.filter((t) => {
      if (sideFilter !== "ALL" && t.type !== sideFilter) return false;
      if (outcomeFilter === "WIN" && !(t.profit > 0)) return false;
      if (outcomeFilter === "LOSS" && !(t.profit <= 0)) return false;
      return true;
    });

    rows.sort((a, b) => {
      let cmp = 0;
      if (sortKey === "closedAt") {
        const ta = a.closedAt ? new Date(a.closedAt).getTime() : 0;
        const tb = b.closedAt ? new Date(b.closedAt).getTime() : 0;
        cmp = ta - tb;
      } else if (sortKey === "profit") {
        cmp = (a.profit || 0) - (b.profit || 0);
      } else if (sortKey === "profitPercent") {
        cmp = (a.profitPercent || 0) - (b.profitPercent || 0);
      } else {
        cmp = a.symbol.localeCompare(b.symbol);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return rows;
  }, [history, sideFilter, outcomeFilter, sortKey, sortDir]);

  const toggleSort = (key: HistorySortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "symbol" ? "asc" : "desc");
    }
  };

  const handleExportHistoryCsv = () => {
    if (filteredHistory.length === 0) {
      toast.info("No closed trades to export");
      return;
    }
    exportCsv(
      [
        "Symbol",
        "Market",
        "Side",
        "Quantity",
        "EntryPrice",
        "ExitPrice",
        "ProfitUSD",
        "ReturnPct",
        "CloseReason",
        "OpenedAt",
        "ClosedAt",
      ],
      filteredHistory.map((t) => [
        t.symbol,
        t.market || "crypto",
        t.type,
        t.quantity,
        t.entryPrice,
        t.currentPrice,
        t.profit.toFixed(2),
        t.profitPercent.toFixed(2),
        t.closeReason || "manual",
        t.openedAt ? new Date(t.openedAt).toISOString() : "",
        t.closedAt ? new Date(t.closedAt).toISOString() : "",
      ]),
      datedFilename("paper-trade-history", "csv")
    );
    toast.success(`Exported ${filteredHistory.length} trades to CSV`);
  };

  if (portfolioQuery.isLoading || !portfolio) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  const equityDeltaPositive = portfolio.equity >= 10000;
  const unrealizedPnl = portfolio.equity - portfolio.balance;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <Wallet className="w-7 h-7 text-blue-400" />
            Paper Trading Portfolio
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            Virtual $10,000 account with live mark-to-market equity and SL/TP management
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              portfolioQuery.refetch();
              historyQuery.refetch();
            }}
            disabled={portfolioQuery.isFetching}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-700 text-sm text-gray-200 hover:bg-gray-800 whitespace-nowrap transition-colors"
          >
            <RefreshCw
              className={`w-4 h-4 ${
                portfolioQuery.isFetching ? "animate-spin" : ""
              }`}
            />
            Refresh
          </button>

          {confirmReset ? (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmReset(false)}
                className="border-gray-700 text-gray-300 hover:bg-gray-800"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={resetMutation.isPending}
                onClick={() => resetMutation.mutate({ userId: "default" })}
                className="bg-red-600 hover:bg-red-500 text-white"
              >
                Confirm Reset
              </Button>
            </div>
          ) : (
            <Button
              variant="outline"
              onClick={() => setConfirmReset(true)}
              className="border-red-500/30 text-red-400 hover:bg-red-500/10 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4 mr-2" />
              Reset Portfolio
            </Button>
          )}
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Cash Balance"
          value={`$${portfolio.balance.toLocaleString(undefined, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`}
          subtitle="Realized balance"
          icon={<Wallet className="w-4 h-4 text-blue-400" />}
        />
        <StatCard
          title="Live Equity"
          value={`$${portfolio.equity.toLocaleString(undefined, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`}
          subtitle={`Unrealized ${unrealizedPnl >= 0 ? "+" : ""}$${unrealizedPnl.toFixed(2)}`}
          subtitleColor={
            unrealizedPnl > 0
              ? "text-emerald-400"
              : unrealizedPnl < 0
              ? "text-red-400"
              : "text-gray-500"
          }
          icon={<BarChart3 className="w-4 h-4 text-blue-400" />}
        />
        <StatCard
          title="Realized P&L"
          value={`${portfolio.totalProfit >= 0 ? "+" : ""}$${portfolio.totalProfit.toFixed(2)}`}
          change={portfolio.totalProfitPercent}
          icon={
            portfolio.totalProfit >= 0 ? (
              <TrendingUp className="w-4 h-4 text-emerald-400" />
            ) : (
              <TrendingDown className="w-4 h-4 text-red-400" />
            )
          }
        />
        <StatCard
          title="Win Rate"
          value={`${portfolio.winRate.toFixed(1)}%`}
          subtitle={`${portfolio.winningTrades}W / ${portfolio.losingTrades}L`}
          icon={<Target className="w-4 h-4 text-amber-400" />}
        />
      </div>

      {/* Equity Curve */}
      <div className="bg-[#111827] rounded-xl border border-gray-800 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              Equity Curve
            </h2>
            <p className="text-xs text-gray-500">
              Realized cumulative P&amp;L plus live mark-to-market equity (baseline $10,000)
            </p>
          </div>
          <span
            className={`text-sm font-mono tabular-nums font-medium ${
              equityDeltaPositive ? "text-emerald-400" : "text-red-400"
            }`}
          >
            {equityDeltaPositive ? "+" : ""}
            {(((portfolio.equity - 10000) / 10000) * 100).toFixed(2)}% vs start
          </span>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={equityData}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="portfolioEqFill" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor={equityDeltaPositive ? "#10b981" : "#ef4444"}
                    stopOpacity={0.28}
                  />
                  <stop
                    offset="95%"
                    stopColor={equityDeltaPositive ? "#10b981" : "#ef4444"}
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
              />
              <YAxis
                domain={["auto", "auto"]}
                tick={{ fill: "#6b7280", fontSize: 11 }}
                axisLine={{ stroke: "#374151" }}
                tickLine={false}
                tickFormatter={(v: number) => `$${v.toLocaleString()}`}
                width={76}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  border: "1px solid #374151",
                  borderRadius: 8,
                  fontSize: 12,
                }}
                labelStyle={{ color: "#9ca3af", marginBottom: 4 }}
                formatter={(value: number, name: string) => [
                  `$${Number(value).toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}`,
                  name === "equity" ? "Equity" : "Step P&L",
                ]}
              />
              <ReferenceLine
                y={10000}
                stroke="#4b5563"
                strokeDasharray="4 4"
                label={{
                  value: "$10k",
                  fill: "#6b7280",
                  fontSize: 10,
                  position: "insideTopRight",
                }}
              />
              <Area
                type="monotone"
                dataKey="equity"
                stroke={equityDeltaPositive ? "#10b981" : "#ef4444"}
                strokeWidth={2}
                fill="url(#portfolioEqFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-800">
        <div className="flex gap-4">
          <button
            type="button"
            onClick={() => setActiveTab("positions")}
            className={`px-3 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
              activeTab === "positions"
                ? "border-blue-500 text-blue-400"
                : "border-transparent text-gray-400 hover:text-white"
            }`}
          >
            Open Positions ({portfolio.openPositions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`px-3 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
              activeTab === "history"
                ? "border-blue-500 text-blue-400"
                : "border-transparent text-gray-400 hover:text-white"
            }`}
          >
            Trade History ({history.length})
          </button>
        </div>

        <p className="text-xs text-gray-500 pb-2">
          Auto-close SL/TP:{" "}
          <span className="text-gray-300 font-medium">
            {settings.autoCloseOnLevels ? "Enabled" : "Manual only"}
          </span>
        </p>
      </div>

      {/* Open Positions */}
      {activeTab === "positions" && (
        <div className="space-y-3">
          {portfolio.openPositions.length === 0 && (
            <div className="text-center py-12 bg-[#111827] rounded-xl border border-gray-800">
              <Target className="w-10 h-10 text-gray-600 mx-auto mb-3" />
              <p className="text-gray-300 font-medium">No open positions</p>
              <p className="text-gray-500 text-sm mt-1">
                Execute a trade from the Dashboard or Signals page to track it live.
              </p>
            </div>
          )}
          {portfolio.openPositions.map((position) => (
            <PositionCard
              key={position.id}
              position={position}
              onChanged={() => {
                utils.trades.portfolio.invalidate();
                utils.trades.history.invalidate();
              }}
            />
          ))}
        </div>
      )}

      {/* Trade History */}
      {activeTab === "history" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1 bg-gray-900 border border-gray-800 rounded-lg p-1">
                {(["ALL", "LONG", "SHORT"] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => setSideFilter(side)}
                    className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap ${
                      sideFilter === side
                        ? "bg-blue-600 text-white"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    {side}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 bg-gray-900 border border-gray-800 rounded-lg p-1">
                {(["ALL", "WIN", "LOSS"] as const).map((outcome) => (
                  <button
                    key={outcome}
                    type="button"
                    onClick={() => setOutcomeFilter(outcome)}
                    className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap ${
                      outcomeFilter === outcome
                        ? "bg-gray-700 text-white"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    {outcome}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportHistoryCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-700 text-xs text-gray-200 hover:bg-gray-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="text-center py-12 bg-[#111827] rounded-xl border border-gray-800">
              <History className="w-10 h-10 text-gray-600 mx-auto mb-3" />
              <p className="text-gray-300 font-medium">
                No matching closed trades
              </p>
              <p className="text-gray-500 text-sm mt-1">
                Closed positions and SL/TP executions will appear here.
              </p>
            </div>
          ) : (
            <div className="bg-[#111827] rounded-xl border border-gray-800 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800 text-xs text-gray-400">
                    <th className="text-left py-3 px-4 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort("symbol")}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        Symbol <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="text-left py-3 px-3 font-medium">Side</th>
                    <th className="text-right py-3 px-3 font-medium">Entry</th>
                    <th className="text-right py-3 px-3 font-medium">Exit</th>
                    <th className="text-right py-3 px-3 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort("profit")}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        P&amp;L ($) <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="text-right py-3 px-3 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort("profitPercent")}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        Return <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="text-left py-3 px-3 font-medium">Reason</th>
                    <th className="text-right py-3 px-4 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort("closedAt")}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        Closed <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800/70">
                  {filteredHistory.map((trade) => {
                    const isWin = trade.profit > 0;
                    const market = (trade.market || "crypto") as MarketType;
                    return (
                      <tr
                        key={trade.id}
                        className="hover:bg-gray-800/30 transition-colors"
                      >
                        <td className="py-3 px-4 font-medium text-white whitespace-nowrap">
                          {trade.symbol}
                          <span className="text-[11px] text-gray-500 ml-1.5 uppercase">
                            {market}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`text-xs font-semibold ${
                              trade.type === "LONG"
                                ? "text-emerald-400"
                                : "text-red-400"
                            }`}
                          >
                            {trade.type}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-gray-300 whitespace-nowrap">
                          ${formatPrice(trade.entryPrice, market)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-gray-300 whitespace-nowrap">
                          ${formatPrice(trade.currentPrice, market)}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                            isWin ? "text-emerald-400" : "text-red-400"
                          }`}
                        >
                          {trade.profit >= 0 ? "+" : ""}$
                          {trade.profit.toFixed(2)}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                            isWin ? "text-emerald-400" : "text-red-400"
                          }`}
                        >
                          {trade.profitPercent >= 0 ? "+" : ""}
                          {trade.profitPercent.toFixed(2)}%
                        </td>
                        <td className="py-3 px-3 text-xs text-gray-400 capitalize whitespace-nowrap">
                          {(trade.closeReason || "manual").replace("_", " ")}
                        </td>
                        <td className="py-3 px-4 text-right text-xs text-gray-400 font-mono tabular-nums whitespace-nowrap">
                          {trade.closedAt
                            ? new Date(trade.closedAt).toLocaleString([], {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PositionCard({
  position,
  onChanged,
}: {
  position: {
    id: string;
    symbol: string;
    market?: MarketType;
    type: "LONG" | "SHORT";
    entryPrice: number;
    currentPrice: number;
    quantity: number;
    profit: number;
    profitPercent: number;
    stopLoss: number;
    takeProfit: number;
    status: "open" | "closed" | "stopped";
    openedAt: Date | string;
  };
  onChanged: () => void;
}) {
  const { addNotification } = useWorkspace();
  const market = (position.market || "crypto") as MarketType;

  const [editingLevels, setEditingLevels] = useState(false);
  const [slDraft, setSlDraft] = useState(position.stopLoss.toString());
  const [tpDraft, setTpDraft] = useState(position.takeProfit.toString());
  const [levelError, setLevelError] = useState<string | null>(null);

  const closeMutation = trpc.trades.close.useMutation({
    onSuccess: (closed) => {
      onChanged();
      const pnl = closed?.profit ?? position.profit;
      toast.success(
        `Closed ${position.symbol} (${pnl >= 0 ? "+" : ""}$${pnl.toFixed(2)})`
      );
      addNotification({
        category: "trade_event",
        title: `Position closed: ${position.symbol}`,
        message: `${position.type} closed at $${formatPrice(
          position.currentPrice,
          market
        )} (${pnl >= 0 ? "+" : ""}$${pnl.toFixed(2)})`,
        link: "/portfolio",
      });
    },
    onError: (err) => {
      toast.error(`Failed to close position: ${err.message}`);
    },
  });

  const updateLevelsMutation = trpc.trades.updateLevels.useMutation({
    onSuccess: (res) => {
      if ("error" in res && res.error) {
        setLevelError(res.error);
        toast.error(res.error);
        return;
      }
      setEditingLevels(false);
      setLevelError(null);
      onChanged();
      toast.success(`Updated SL/TP levels for ${position.symbol}`);
      addNotification({
        category: "trade_event",
        title: `SL/TP updated: ${position.symbol}`,
        message: `SL $${slDraft} · TP $${tpDraft}`,
        link: "/portfolio",
      });
    },
    onError: (err) => {
      setLevelError(err.message);
      toast.error(`Failed to update SL/TP: ${err.message}`);
    },
  });

  const parsedSl = parseFloat(slDraft);
  const parsedTp = parseFloat(tpDraft);
  const liveRr = (() => {
    if (!Number.isFinite(parsedSl) || !Number.isFinite(parsedTp)) return null;
    const risk = Math.abs(position.entryPrice - parsedSl);
    const reward = Math.abs(parsedTp - position.entryPrice);
    if (risk <= 0) return null;
    return reward / risk;
  })();

  const handleSaveLevels = () => {
    setLevelError(null);
    if (
      !Number.isFinite(parsedSl) ||
      !Number.isFinite(parsedTp) ||
      parsedSl <= 0 ||
      parsedTp <= 0
    ) {
      setLevelError("SL and TP must be positive numbers.");
      return;
    }
    if (position.type === "LONG") {
      if (parsedSl >= position.entryPrice) {
        setLevelError("Long Stop Loss must be below entry price.");
        return;
      }
      if (parsedTp <= position.entryPrice) {
        setLevelError("Long Take Profit must be above entry price.");
        return;
      }
    } else {
      if (parsedSl <= position.entryPrice) {
        setLevelError("Short Stop Loss must be above entry price.");
        return;
      }
      if (parsedTp >= position.entryPrice) {
        setLevelError("Short Take Profit must be below entry price.");
        return;
      }
    }

    updateLevelsMutation.mutate({
      userId: "default",
      positionId: position.id,
      stopLoss: parsedSl,
      takeProfit: parsedTp,
    });
  };

  const isProfit = position.profit >= 0;

  return (
    <div
      className={`bg-[#111827] rounded-xl border border-gray-800 border-l-2 p-4 ${
        position.type === "LONG"
          ? "border-l-emerald-500/70"
          : "border-l-red-500/70"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm">
            <span
              className={`font-semibold ${
                position.type === "LONG" ? "text-emerald-400" : "text-red-400"
              }`}
            >
              {position.type}
            </span>
            <span className="text-gray-600">·</span>
            <span className="text-base font-semibold text-white">
              {position.symbol}
            </span>
            <span className="text-xs text-gray-500 uppercase">{market}</span>
            {position.status === "stopped" && (
              <span className="text-xs text-amber-400 font-medium">
                · Level Hit
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 font-mono tabular-nums mt-0.5">
            Qty {position.quantity.toFixed(4)} · Opened{" "}
            {new Date(position.openedAt).toLocaleString([], {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        </div>

        <div className="text-right font-mono tabular-nums">
          <p
            className={`text-lg font-bold ${
              isProfit ? "text-emerald-400" : "text-red-400"
            }`}
          >
            {isProfit ? "+" : ""}${position.profit.toFixed(2)}
          </p>
          <p
            className={`text-xs ${
              isProfit ? "text-emerald-400" : "text-red-400"
            }`}
          >
            {position.profitPercent >= 0 ? "+" : ""}
            {position.profitPercent.toFixed(2)}%
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4 pt-3 border-t border-gray-800/80 text-sm">
        <div>
          <p className="text-xs text-gray-500">Entry</p>
          <p className="text-gray-100 font-mono tabular-nums">
            ${formatPrice(position.entryPrice, market)}
          </p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Current</p>
          <p className="text-white font-mono tabular-nums">
            ${formatPrice(position.currentPrice, market)}
          </p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Stop Loss</p>
          <p className="text-red-400 font-mono tabular-nums">
            ${formatPrice(position.stopLoss, market)}
          </p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Take Profit</p>
          <p className="text-emerald-400 font-mono tabular-nums">
            ${formatPrice(position.takeProfit, market)}
          </p>
        </div>
      </div>

      {editingLevels && (
        <div className="mt-4 pt-3 border-t border-gray-800 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-gray-400 mb-1">
                Stop Loss ($)
              </label>
              <input
                type="number"
                step="any"
                value={slDraft}
                onChange={(e) => setSlDraft(e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 rounded-md px-3 py-1.5 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">
                Take Profit ($)
              </label>
              <input
                type="number"
                step="any"
                value={tpDraft}
                onChange={(e) => setTpDraft(e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 rounded-md px-3 py-1.5 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex flex-col justify-end">
              <p className="text-xs text-gray-500">Estimated R:R</p>
              <p className="text-sm font-mono tabular-nums text-white py-1">
                {liveRr !== null ? `1 : ${liveRr.toFixed(2)}` : "—"}
              </p>
            </div>
          </div>

          {levelError && (
            <p className="text-xs text-red-400">{levelError}</p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingLevels(false);
                setLevelError(null);
                setSlDraft(position.stopLoss.toString());
                setTpDraft(position.takeProfit.toString());
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-gray-700 text-xs text-gray-300 hover:bg-gray-800 whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
            <button
              type="button"
              disabled={updateLevelsMutation.isPending}
              onClick={handleSaveLevels}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              Save Levels
            </button>
          </div>
        </div>
      )}

      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setSlDraft(position.stopLoss.toString());
            setTpDraft(position.takeProfit.toString());
            setLevelError(null);
            setEditingLevels((prev) => !prev);
          }}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-700 text-xs font-medium text-gray-200 hover:bg-gray-800 whitespace-nowrap transition-colors"
        >
          <Pencil className="w-3.5 h-3.5" />
          Edit SL / TP
        </button>
        <Button
          disabled={closeMutation.isPending}
          onClick={() =>
            closeMutation.mutate({
              userId: "default",
              positionId: position.id,
              exitPrice: position.currentPrice,
            })
          }
          className="flex-1 bg-gray-800 hover:bg-gray-700 text-white border border-gray-700"
        >
          {closeMutation.isPending ? "Closing..." : "Close Position"}
        </Button>
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  change,
  subtitle,
  subtitleColor = "text-gray-500",
  icon,
}: {
  title: string;
  value: string;
  change?: number;
  subtitle?: string;
  subtitleColor?: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="bg-[#111827] rounded-xl border border-gray-800 p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-gray-400">{title}</span>
        {icon}
      </div>
      <div className="text-2xl font-bold text-white font-mono tabular-nums">
        {value}
      </div>
      {change !== undefined && (
        <div
          className={`text-xs mt-1 font-mono tabular-nums ${
            change >= 0 ? "text-emerald-400" : "text-red-400"
          }`}
        >
          {change >= 0 ? "+" : ""}
          {change.toFixed(2)}%
        </div>
      )}
      {subtitle && (
        <div className={`text-xs mt-1 font-mono tabular-nums ${subtitleColor}`}>
          {subtitle}
        </div>
      )}
    </div>
  );
}
