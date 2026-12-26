import { useState } from "react";
import { toast } from "sonner";
import {
  Copy,
  Check,
  Download,
  Play,
  ShieldCheck,
  ShieldAlert,
  Trash2,
  Loader2,
  Cable,
} from "lucide-react";
import { trpc } from "../providers/trpc";
import { useWorkspace } from "@/providers/workspace";
import { formatPrice, findMarketForSymbol, type MarketType } from "@/lib/symbols";

export default function MT5() {
  const utils = trpc.useUtils();
  const { settings, addNotification } = useWorkspace();

  const [copiedUrl, setCopiedUrl] = useState(false);
  const [testSymbol, setTestSymbol] = useState("EURUSD");
  const [testMarket, setTestMarket] = useState<MarketType>("forex");
  const [testAction, setTestAction] = useState<"BUY" | "SELL">("BUY");
  const [executingId, setExecutingId] = useState<string | null>(null);

  const signalsQuery = trpc.mt5.signals.useQuery(undefined, {
    refetchInterval: 10000,
  });
  const infoQuery = trpc.mt5.info.useQuery();

  const clearMutation = trpc.mt5.clear.useMutation({
    onSuccess: () => {
      signalsQuery.refetch();
      toast.info("Cleared MT5 signal log");
    },
  });

  const simulateMutation = trpc.mt5.simulate.useMutation({
    onSuccess: (res) => {
      signalsQuery.refetch();
      toast.success(
        `Simulated ${res.signal.action} ${res.signal.symbol} signal`
      );
      addNotification({
        category: "signal",
        title: `MT5 test signal: ${res.signal.symbol}`,
        message: `${res.signal.action} @ ${res.signal.price} (SL ${res.signal.stopLoss} / TP ${res.signal.takeProfit})`,
        link: "/mt5",
      });
    },
    onError: (err) => {
      toast.error(`Simulation failed: ${err.message}`);
    },
  });

  const openTradeMutation = trpc.trades.open.useMutation({
    onSuccess: (pos) => {
      setExecutingId(null);
      utils.trades.portfolio.invalidate();
      utils.trades.history.invalidate();
      if (!pos) {
        toast.error("Could not open paper trade from this MT5 signal.");
        return;
      }
      toast.success(`Paper trade opened: ${pos.type} ${pos.symbol}`);
      addNotification({
        category: "trade_event",
        title: `MT5 → Paper trade: ${pos.symbol}`,
        message: `${pos.type} qty ${pos.quantity.toFixed(4)} @ $${pos.entryPrice}`,
        link: "/portfolio",
      });
    },
    onError: (err) => {
      setExecutingId(null);
      toast.error(`Paper trade failed: ${err.message}`);
    },
  });

  const signals = signalsQuery.data ?? [];
  const fullWebhookUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/mt5/webhook`
      : "/api/mt5/webhook";

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(fullWebhookUrl);
      setCopiedUrl(true);
      toast.success("Copied webhook URL");
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      toast.error("Could not copy URL");
    }
  };

  const handlePaperTrade = (item: (typeof signals)[number]) => {
    const action = item.signal.action;
    if (action !== "BUY" && action !== "SELL") return;
    if (item.signal.stopLoss <= 0 || item.signal.takeProfit <= 0) {
      toast.error("Signal is missing valid Stop Loss / Take Profit levels.");
      return;
    }
    const market =
      item.converted?.market ?? findMarketForSymbol(item.signal.symbol) ?? "forex";
    setExecutingId(item.id);
    openTradeMutation.mutate({
      userId: "default",
      symbol: item.signal.symbol,
      market,
      signal: action,
      entryPrice: item.signal.price,
      stopLoss: item.signal.stopLoss,
      takeProfit: item.signal.takeProfit,
      riskPercent: settings.riskPerTrade,
    });
  };

  const secretConfigured = infoQuery.data?.secretConfigured ?? false;

  return (
    <div className="space-y-6 text-white">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <Cable className="w-7 h-7 text-blue-400" />
            MT5 Integration
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            Receive authenticated webhook signals from MetaTrader 5 Expert Advisors and test them in paper trading
          </p>
        </div>

        <a
          href="/api/mt5/ea-template"
          download="MT5_EA.mq5"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white whitespace-nowrap transition-colors"
        >
          <Download className="w-4 h-4" />
          Download MT5_EA.mq5
        </a>
      </div>

      {/* Readiness & Endpoint */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-white">
              Webhook Endpoint
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                secretConfigured ? "text-emerald-400" : "text-amber-400"
              }`}
            >
              {secretConfigured ? (
                <ShieldCheck className="w-3.5 h-3.5" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5" />
              )}
              {secretConfigured ? "Secret configured" : "Secret not set"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <code className="flex-1 bg-gray-950 border border-gray-800 rounded-lg px-3 py-2 text-xs text-emerald-400 font-mono truncate">
              {fullWebhookUrl}
            </code>
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-700 text-xs text-gray-200 hover:bg-gray-800 whitespace-nowrap"
            >
              {copiedUrl ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedUrl ? "Copied" : "Copy"}
            </button>
          </div>

          <div className="space-y-1.5 text-xs font-mono text-gray-400 border-t border-gray-800 pt-3">
            <p>
              Method: <span className="text-blue-400">POST</span>
            </p>
            <p>
              Header:{" "}
              <span className="text-amber-300">
                X-MT5-Secret: &lt;MT5_WEBHOOK_SECRET&gt;
              </span>
            </p>
            <p className="font-sans text-gray-500 pt-1">
              {infoQuery.data?.note ??
                "Configure MT5_WEBHOOK_SECRET on the server to accept live EA webhooks."}
            </p>
          </div>
        </div>

        {/* Pipeline Simulator */}
        <div className="bg-[#111827] border border-gray-800 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              Test Pipeline
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Inject a sample MT5 signal using the latest quote to verify webhook processing and one-click paper trading.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <select
              value={testMarket}
              onChange={(e) => {
                const m = e.target.value as MarketType;
                setTestMarket(m);
                setTestSymbol(
                  m === "crypto"
                    ? "BTCUSDT"
                    : m === "forex"
                    ? "EURUSD"
                    : m === "stocks"
                    ? "AAPL"
                    : "GOLD"
                );
              }}
              className="bg-gray-950 border border-gray-700 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="forex">Forex</option>
              <option value="crypto">Crypto</option>
              <option value="stocks">Stocks</option>
              <option value="commodities">Commodities</option>
            </select>
            <input
              type="text"
              value={testSymbol}
              onChange={(e) => setTestSymbol(e.target.value.toUpperCase())}
              className="bg-gray-950 border border-gray-700 rounded-lg px-2.5 py-2 text-xs text-white font-mono focus:outline-none focus:border-blue-500"
            />
            <select
              value={testAction}
              onChange={(e) => setTestAction(e.target.value as "BUY" | "SELL")}
              className="bg-gray-950 border border-gray-700 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="BUY">BUY</option>
              <option value="SELL">SELL</option>
            </select>
          </div>

          <button
            type="button"
            disabled={simulateMutation.isPending}
            onClick={() =>
              simulateMutation.mutate({
                symbol: testSymbol,
                market: testMarket,
                action: testAction,
                volume: 0.1,
              })
            }
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-blue-500/40 bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 text-sm font-medium transition-colors"
          >
            {simulateMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            Send Test Signal
          </button>
        </div>
      </div>

      {/* Setup Guide */}
      <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
        <h2 className="text-base font-semibold text-white mb-3">Setup Guide</h2>
        <ol className="space-y-2.5">
          <SetupStep number={1}>
            Set{" "}
            <code className="bg-gray-900 text-blue-300 px-1.5 py-0.5 rounded text-xs font-mono">
              MT5_WEBHOOK_SECRET
            </code>{" "}
            in your server environment variables.
          </SetupStep>
          <SetupStep number={2}>
            In MetaTrader 5, go to{" "}
            <span className="text-white">
              Tools &gt; Options &gt; Expert Advisors
            </span>{" "}
            and allow WebRequests for your app origin URL.
          </SetupStep>
          <SetupStep number={3}>
            Download{" "}
            <code className="bg-gray-900 text-amber-300 px-1.5 py-0.5 rounded text-xs font-mono">
              MT5_EA.mq5
            </code>{" "}
            above, compile it in MetaEditor (<span className="font-mono">F7</span>), and attach it to a chart.
          </SetupStep>
          <SetupStep number={4}>
            Paste the webhook URL and matching secret into the EA inputs to forward live signals here.
          </SetupStep>
        </ol>
      </div>

      {/* Received Signals */}
      <div className="bg-[#111827] border border-gray-800 rounded-xl p-5">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="text-base font-semibold text-white">
            Received Signals ({signals.length})
          </h2>
          <button
            type="button"
            onClick={() => clearMutation.mutate()}
            disabled={clearMutation.isPending || signals.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-red-400 border border-red-500/30 hover:bg-red-500/10 rounded-lg transition-colors disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear History
          </button>
        </div>

        {signalsQuery.isLoading ? (
          <div className="text-center py-10 text-gray-500 text-sm">
            Loading signals...
          </div>
        ) : signals.length === 0 ? (
          <div className="text-center py-10 text-gray-500 text-sm">
            No signals received yet. Use Test Pipeline above or connect your MT5 EA.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-xs text-gray-400 text-left">
                  <th className="pb-2.5 pr-4 font-medium">Time</th>
                  <th className="pb-2.5 pr-4 font-medium">Symbol</th>
                  <th className="pb-2.5 pr-4 font-medium">Action</th>
                  <th className="pb-2.5 pr-4 font-medium text-right">Price</th>
                  <th className="pb-2.5 pr-4 font-medium text-right">SL</th>
                  <th className="pb-2.5 pr-4 font-medium text-right">TP</th>
                  <th className="pb-2.5 pr-4 font-medium text-right">Lots</th>
                  <th className="pb-2.5 pr-4 font-medium">Status</th>
                  <th className="pb-2.5 font-medium text-right">Execute</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/60">
                {signals.map((item) => {
                  const mkt =
                    item.converted?.market ??
                    findMarketForSymbol(item.signal.symbol) ??
                    "forex";
                  const actionable =
                    item.status === "processed" &&
                    (item.signal.action === "BUY" ||
                      item.signal.action === "SELL");
                  return (
                    <tr
                      key={item.id}
                      className="text-gray-300 hover:bg-gray-800/20"
                    >
                      <td className="py-2.5 pr-4 text-xs text-gray-500 font-mono tabular-nums whitespace-nowrap">
                        {new Date(item.received).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </td>
                      <td className="py-2.5 pr-4 font-semibold text-white whitespace-nowrap">
                        {item.signal.symbol}
                      </td>
                      <td className="py-2.5 pr-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            item.signal.action === "BUY"
                              ? "text-emerald-400"
                              : item.signal.action === "SELL"
                              ? "text-red-400"
                              : "text-amber-400"
                          }`}
                        >
                          {item.signal.action}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                        ${formatPrice(item.signal.price, mkt)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-red-400">
                        ${formatPrice(item.signal.stopLoss, mkt)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-emerald-400">
                        ${formatPrice(item.signal.takeProfit, mkt)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-gray-400">
                        {item.signal.volume}
                      </td>
                      <td className="py-2.5 pr-4 text-xs whitespace-nowrap">
                        <span
                          className={
                            item.status === "processed"
                              ? "text-emerald-400"
                              : "text-red-400"
                          }
                          title={item.reason}
                        >
                          {item.status === "processed" ? "Processed" : "Rejected"}
                        </span>
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        {actionable ? (
                          <button
                            type="button"
                            disabled={
                              openTradeMutation.isPending &&
                              executingId === item.id
                            }
                            onClick={() => handlePaperTrade(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-gray-700 text-xs text-gray-200 hover:bg-gray-800 whitespace-nowrap"
                          >
                            {executingId === item.id &&
                            openTradeMutation.isPending ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Play className="w-3 h-3" />
                            )}
                            Paper Trade
                          </button>
                        ) : (
                          <span className="text-xs text-gray-600">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function SetupStep({
  number,
  children,
}: {
  number: number;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-start gap-3">
      <span className="flex-shrink-0 w-5 h-5 rounded-full bg-blue-600/20 border border-blue-500/40 text-blue-400 text-[11px] font-bold flex items-center justify-center mt-0.5">
        {number}
      </span>
      <span className="text-gray-300 text-sm leading-6">{children}</span>
    </li>
  );
}
