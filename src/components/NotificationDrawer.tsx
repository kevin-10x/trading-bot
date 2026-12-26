import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import {
  Bell,
  BellRing,
  CheckCheck,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { useWorkspace } from "@/providers/workspace";
import {
  ALL_SYMBOLS,
  findMarketForSymbol,
  formatPrice,
  type MarketType,
} from "@/lib/symbols";
import { Button } from "@/components/ui/button";

export default function NotificationDrawer() {
  const navigate = useNavigate();
  const {
    alerts,
    addAlert,
    removeAlert,
    toggleAlertStatus,
    clearTriggeredAlerts,
    notifications,
    unreadCount,
    markAllRead,
    markRead,
    clearNotifications,
    alertDrawerOpen,
    alertDrawerTab,
    setAlertDrawerTab,
    closeAlertDrawer,
    alertPrefill,
    clearAlertPrefill,
  } = useWorkspace();

  const [symbol, setSymbol] = useState("BTCUSDT");
  const [market, setMarket] = useState<MarketType>("crypto");
  const [operator, setOperator] = useState<"above" | "below">("above");
  const [targetPrice, setTargetPrice] = useState("");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (alertPrefill) {
      setSymbol(alertPrefill.symbol.toUpperCase());
      setMarket(alertPrefill.market);
      if (alertPrefill.targetPrice !== undefined && alertPrefill.targetPrice > 0) {
        setTargetPrice(String(Number(alertPrefill.targetPrice.toFixed(4))));
      }
      clearAlertPrefill();
    }
  }, [alertPrefill, clearAlertPrefill]);

  useEffect(() => {
    if (!alertDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAlertDrawer();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [alertDrawerOpen, closeAlertDrawer]);

  if (!alertDrawerOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericTarget = parseFloat(targetPrice);
    if (!Number.isFinite(numericTarget) || numericTarget <= 0) {
      setFormError("Enter a valid target price greater than 0.");
      return;
    }
    setFormError(null);
    addAlert({
      symbol,
      market,
      operator,
      targetPrice: numericTarget,
      note,
    });
    setTargetPrice("");
    setNote("");
  };

  const activeAlerts = alerts.filter((a) => a.status === "active").length;
  const triggeredAlerts = alerts.filter((a) => a.status === "triggered").length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60"
        onClick={closeAlertDrawer}
        aria-hidden="true"
      />

      {/* Panel */}
      <aside className="relative z-10 w-full max-w-md bg-[#111827] border-l border-gray-800 h-full flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-blue-400" />
            <h2 className="text-base font-semibold text-white">
              Alerts &amp; Activity
            </h2>
            {unreadCount > 0 && (
              <span className="text-xs font-mono tabular-nums text-blue-400">
                {unreadCount} unread
              </span>
            )}
          </div>
          <button
            onClick={closeAlertDrawer}
            className="p-1.5 text-gray-400 hover:text-white rounded-md hover:bg-gray-800 transition-colors"
            aria-label="Close notifications panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented tabs */}
        <div className="flex gap-1 p-3 border-b border-gray-800">
          <button
            onClick={() => setAlertDrawerTab("activity")}
            className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              alertDrawerTab === "activity"
                ? "bg-blue-600 text-white"
                : "text-gray-400 hover:text-white hover:bg-gray-800"
            }`}
          >
            Activity ({notifications.length})
          </button>
          <button
            onClick={() => setAlertDrawerTab("alerts")}
            className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              alertDrawerTab === "alerts"
                ? "bg-blue-600 text-white"
                : "text-gray-400 hover:text-white hover:bg-gray-800"
            }`}
          >
            Price Alerts ({activeAlerts} active)
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {alertDrawerTab === "activity" ? (
            <div className="p-4 space-y-3">
              {notifications.length > 0 && (
                <div className="flex items-center justify-between pb-2 border-b border-gray-800">
                  <button
                    onClick={markAllRead}
                    className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Mark all read
                  </button>
                  <button
                    onClick={clearNotifications}
                    className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear
                  </button>
                </div>
              )}

              {notifications.length === 0 ? (
                <div className="text-center py-14">
                  <Bell className="w-10 h-10 text-gray-600 mx-auto mb-3" />
                  <p className="text-sm text-gray-300">No activity yet</p>
                  <p className="text-xs text-gray-500 mt-1">
                    Triggered price alerts and trade events will appear here.
                  </p>
                  <Button
                    size="sm"
                    onClick={() => setAlertDrawerTab("alerts")}
                    className="mt-4 bg-blue-600 hover:bg-blue-500"
                  >
                    Create Price Alert
                  </Button>
                </div>
              ) : (
                <div className="divide-y divide-gray-800">
                  {notifications.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        markRead(item.id);
                        if (item.link) {
                          navigate(item.link);
                          closeAlertDrawer();
                        }
                      }}
                      className={`w-full text-left py-3 px-2 rounded-md transition-colors hover:bg-gray-800/60 ${
                        !item.read ? "bg-blue-500/5" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-medium capitalize ${
                            item.category === "price_alert"
                              ? "text-amber-400"
                              : item.category === "risk_warning"
                                ? "text-red-400"
                                : "text-blue-400"
                          }`}
                        >
                          {item.category.replace("_", " ")}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-gray-500">
                          {new Date(item.timestamp).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <p
                        className={`text-sm mt-1 ${
                          item.read ? "text-gray-300" : "text-white font-medium"
                        }`}
                      >
                        {item.title}
                      </p>
                      <p className="text-xs text-gray-400 mt-0.5 leading-relaxed">
                        {item.message}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 space-y-5">
              {/* New Alert Form */}
              <form
                onSubmit={handleSubmit}
                className="space-y-3 pb-5 border-b border-gray-800"
              >
                <p className="text-xs font-medium text-gray-400">
                  New price alert
                </p>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-gray-500 mb-1">
                      Symbol
                    </label>
                    <select
                      value={symbol}
                      onChange={(e) => {
                        const next = e.target.value;
                        setSymbol(next);
                        setMarket(findMarketForSymbol(next));
                      }}
                      className="w-full bg-gray-900 border border-gray-700 rounded-md px-2.5 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    >
                      {ALL_SYMBOLS.map((item) => (
                        <option key={`${item.market}:${item.symbol}`} value={item.symbol}>
                          {item.symbol} ({item.market})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-gray-500 mb-1">
                      Condition
                    </label>
                    <div className="grid grid-cols-2 gap-1 bg-gray-900 p-0.5 rounded-md border border-gray-700">
                      {(["above", "below"] as const).map((op) => (
                        <button
                          key={op}
                          type="button"
                          onClick={() => setOperator(op)}
                          className={`py-1.5 text-xs font-medium capitalize rounded transition-colors ${
                            operator === op
                              ? "bg-blue-600 text-white"
                              : "text-gray-400 hover:text-white"
                          }`}
                        >
                          {op}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-gray-500 mb-1">
                      Target price ($)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="e.g. 50000"
                      value={targetPrice}
                      onChange={(e) => setTargetPrice(e.target.value)}
                      className="w-full bg-gray-900 border border-gray-700 rounded-md px-2.5 py-2 text-xs font-mono tabular-nums text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-gray-500 mb-1">
                      Note (optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Breakout level"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className="w-full bg-gray-900 border border-gray-700 rounded-md px-2.5 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {formError && (
                  <p className="text-xs text-red-400">{formError}</p>
                )}

                <Button
                  type="submit"
                  className="w-full bg-blue-600 hover:bg-blue-500 text-xs"
                  size="sm"
                >
                  <Plus className="w-3.5 h-3.5 mr-1.5" />
                  Add Alert
                </Button>
              </form>

              {/* Existing Alerts */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-gray-400">
                    Saved alerts ({alerts.length})
                  </p>
                  {triggeredAlerts > 0 && (
                    <button
                      onClick={clearTriggeredAlerts}
                      className="text-xs text-gray-400 hover:text-red-400"
                    >
                      Clear triggered
                    </button>
                  )}
                </div>

                {alerts.length === 0 ? (
                  <div className="text-center py-8">
                    <BellRing className="w-8 h-8 text-gray-600 mx-auto mb-2" />
                    <p className="text-xs text-gray-500">
                      No price alerts yet. Active alerts are checked every 30s
                      while the app is open.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-800">
                    {alerts.map((alert) => (
                      <div
                        key={alert.id}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-sm">
                            <span className="font-semibold text-white">
                              {alert.symbol}
                            </span>
                            <span className="text-gray-500">·</span>
                            <span
                              className={
                                alert.operator === "above"
                                  ? "text-green-400 text-xs capitalize"
                                  : "text-red-400 text-xs capitalize"
                              }
                            >
                              {alert.operator}
                            </span>
                            <span className="font-mono tabular-nums text-white text-xs">
                              ${formatPrice(alert.targetPrice, alert.market)}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-500 mt-0.5 truncate">
                            {alert.status === "triggered"
                              ? `Triggered${
                                  alert.triggeredAt
                                    ? ` · ${new Date(
                                        alert.triggeredAt
                                      ).toLocaleTimeString([], {
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      })}`
                                    : ""
                                }`
                              : "Active"}
                            {alert.note ? ` · ${alert.note}` : ""}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => toggleAlertStatus(alert.id)}
                            title={
                              alert.status === "active"
                                ? "Mark triggered"
                                : "Re-arm alert"
                            }
                            className="p-1.5 text-gray-400 hover:text-blue-400 hover:bg-gray-800 rounded-md transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => removeAlert(alert.id)}
                            title="Delete alert"
                            className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-gray-800 rounded-md transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
